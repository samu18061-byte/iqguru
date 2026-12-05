(function () {
    'use strict';

    var BANKS = window.IQ_BANKS || {};
    var SCORING = window.IQScoring;
    var CONFIG = window.IQ_CONFIG || { price: '$4.99', paymentLink: '' };
    var PRICE = CONFIG.price || '$4.99';
    var TEST_SECONDS = 10 * 60;
    var SESSION_KEY = 'iqguru_session_v2';
    var RESULT_KEY = 'iqguru_result_v1';
    var UNLOCK_KEY = 'iqguru_unlocked_v1';

    var dom = {};
    var views = {};
    var session = null;
    var result = null;
    var timerId = null;
    var processing = false;
    var paymentOpened = false;

    init();

    function init() {
        cacheDom();
        bindEvents();
        if (window.IQMotion) IQMotion.init();
        loadStoredState();
    }

    function cacheDom() {
        ['timer', 'startBtn', 'resumeBox', 'resumeText', 'resumeBtn', 'restartBtn',
            'ageForm', 'ageInput', 'ageError', 'ageBackBtn',
            'qSection', 'qCount', 'progressBar', 'progressFill', 'qPrompt', 'options',
            'backBtn', 'nextBtn', 'paywallTitle', 'paywallLede', 'priceLabel', 'payBtn',
            'payStatus', 'testMode', 'iqScore', 'bandLabel', 'percentile', 'rawScore',
            'timeUsed', 'percentileShort', 'sectionList', 'interpretation', 'retakeBtn',
            'paywallResetBtn'
        ].forEach(function (id) {
            dom[id] = document.getElementById(id);
        });
        views.home = document.getElementById('view-home');
        views.age = document.getElementById('view-age');
        views.test = document.getElementById('view-test');
        views.paywall = document.getElementById('view-paywall');
        views.result = document.getElementById('view-result');
    }

    function bindEvents() {
        dom.startBtn.addEventListener('click', requestStart);
        dom.resumeBtn.addEventListener('click', resumeTest);
        dom.restartBtn.addEventListener('click', requestStart);
        dom.ageForm.addEventListener('submit', handleAgeSubmit);
        dom.ageInput.addEventListener('input', clearAgeError);
        dom.ageBackBtn.addEventListener('click', function () { show('home'); });
        dom.backBtn.addEventListener('click', goBack);
        dom.nextBtn.addEventListener('click', goNext);
        dom.payBtn.addEventListener('click', handlePayment);
        dom.paywallResetBtn.addEventListener('click', leavePaywall);
        dom.retakeBtn.addEventListener('click', retake);

        document.querySelectorAll('[data-home]').forEach(function (link) {
            link.addEventListener('click', function (event) {
                if (session || result) return;
                event.preventDefault();
                show('home');
            });
        });

        document.addEventListener('keydown', handleKeyboard);

        window.addEventListener('beforeunload', function (event) {
            if (session && !views.test.hidden) {
                event.preventDefault();
                event.returnValue = '';
            }
        });
    }

    function loadStoredState() {
        var storedResult = readStore(RESULT_KEY);
        if (storedResult) {
            try {
                var parsed = JSON.parse(storedResult);
                if (parsed && typeof parsed.iq === 'number' && Array.isArray(parsed.sections)) {
                    result = parsed;
                    renderPaywall();
                    if (readSessionUnlock() === String(result.finishedAt)) {
                        renderResult();
                        show('result');
                    } else {
                        show('paywall');
                    }
                    return;
                }
            } catch (error) {
                void error;
            }
            removeStore(RESULT_KEY);
        }

        session = parseSession(readStore(SESSION_KEY));
        if (session) {
            if (remainingSeconds() <= 0) {
                removeStore(SESSION_KEY);
                session = null;
                dom.resumeBox.hidden = false;
                dom.resumeBtn.hidden = true;
                dom.restartBtn.textContent = 'Start a new test';
                dom.resumeText.textContent = 'Your last attempt ran out of time before it was submitted.';
            } else {
                dom.resumeBtn.hidden = false;
                dom.restartBtn.textContent = 'Start over';
                dom.resumeText.textContent = 'Question ' + (session.index + 1) + ' of ' + questions().length
                    + '. About ' + formatClock(remainingSeconds()) + ' left.';
                dom.resumeBox.hidden = false;
            }
        }

        show('home');
    }

    function bankKeyForAge(age) {
        if (age <= 8) return 'child';
        if (age <= 12) return 'junior';
        if (age <= 17) return 'teen';
        return 'adult';
    }

    function questions() {
        if (session && BANKS[session.bank] && BANKS[session.bank].length) {
            return BANKS[session.bank];
        }
        return BANKS.adult || [];
    }

    function parseSession(raw) {
        if (!raw) return null;
        try {
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed.startedAt !== 'number' || !parsed.answers || typeof parsed.answers !== 'object') return null;

            var age = Number(parsed.age);
            if (!Number.isFinite(age) || age < 5 || age > 99) age = null;

            var bank = age === null ? parsed.bank : bankKeyForAge(age);
            var list = BANKS[bank] || [];
            if (!list.length) return null;

            var index = Number(parsed.index);
            parsed.age = age;
            parsed.bank = bank;
            parsed.index = Number.isInteger(index) ? Math.min(Math.max(index, 0), list.length - 1) : 0;
            return parsed;
        } catch (error) {
            return null;
        }
    }

    function show(name) {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }
        Object.keys(views).forEach(function (key) {
            views[key].hidden = key !== name;
        });
        dom.timer.hidden = name !== 'test';
        window.scrollTo(0, 0);
        window.requestAnimationFrame(function () {
            window.scrollTo(0, 0);
        });
        if (window.IQMotion) {
            IQMotion.enter(views[name]);
            if (name === 'home') IQMotion.refresh();
        }
    }

    function requestStart() {
        if (session && !window.confirm('Start a new test? Your current progress will be cleared.')) return;
        if (result && !window.confirm('Start a new test? Your last report will be cleared.')) return;
        clearResultState();
        dom.resumeBox.hidden = true;
        dom.ageError.hidden = true;
        show('age');
    }

    function clearAgeError() {
        dom.ageError.hidden = true;
    }

    function handleAgeSubmit(event) {
        event.preventDefault();
        var value = dom.ageInput.value.trim();
        var age = Number(value);
        if (!/^\d{1,2}$/.test(value) || !Number.isInteger(age) || age < 5 || age > 99) {
            dom.ageError.hidden = false;
            dom.ageInput.focus();
            return;
        }
        dom.ageError.hidden = true;
        beginTest(age);
    }

    function beginTest(age) {
        var bank = bankKeyForAge(age);
        if (!BANKS[bank] || !BANKS[bank].length) {
            dom.ageError.hidden = false;
            return;
        }
        session = {
            startedAt: Date.now(),
            answers: {},
            index: 0,
            age: age,
            bank: bank
        };
        saveSession();
        renderQuestion('next');
        show('test');
        startTimer();
    }

    function resumeTest() {
        if (!session) return;
        if (remainingSeconds() <= 0) {
            finish(true);
            return;
        }
        renderQuestion('next');
        show('test');
        startTimer();
    }

    function renderQuestion(direction) {
        var list = questions();
        var index = session.index;
        var question = list[index];
        if (!question) {
            finish(false);
            return;
        }

        dom.qSection.textContent = question.section;
        dom.qCount.textContent = 'Question ' + (index + 1) + ' of ' + list.length;
        dom.progressBar.setAttribute('aria-valuenow', String(index + 1));
        dom.progressBar.setAttribute('aria-valuemax', String(list.length));
        dom.progressFill.style.width = ((index + 1) / list.length * 100) + '%';
        dom.qPrompt.textContent = question.prompt;

        dom.options.innerHTML = '';
        question.options.forEach(function (label, optionIndex) {
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'option';
            button.setAttribute('aria-pressed', String(session.answers[index] === optionIndex));

            var key = document.createElement('span');
            key.className = 'option-key';
            key.textContent = 'ABCD'[optionIndex];

            var text = document.createElement('span');
            text.className = 'option-text';
            text.textContent = label;

            button.appendChild(key);
            button.appendChild(text);
            button.addEventListener('click', function (event) { choose(optionIndex, event); });
            dom.options.appendChild(button);
        });

        dom.backBtn.disabled = index === 0;
        dom.nextBtn.textContent = index === list.length - 1 ? 'Finish test' : 'Next';
        dom.qPrompt.focus({ preventScroll: true });
        if (window.IQMotion) {
            IQMotion.question(document.querySelector('#view-test .question'), dom.options.children, direction);
        }
    }

    function choose(optionIndex, event) {
        if (!session) return;
        session.answers[session.index] = optionIndex;
        saveSession();
        Array.prototype.forEach.call(dom.options.children, function (button, index) {
            button.setAttribute('aria-pressed', String(index === optionIndex));
        });
        if (window.IQMotion) IQMotion.pick(dom.options.children[optionIndex], event);
    }

    function goBack() {
        if (!session || session.index === 0) return;
        session.index -= 1;
        saveSession();
        renderQuestion('prev');
    }

    function goNext() {
        if (!session) return;
        var list = questions();
        if (session.index === list.length - 1) {
            var answered = Object.keys(session.answers).length;
            var unanswered = list.length - answered;
            if (unanswered > 0 && !window.confirm('You have ' + unanswered + ' unanswered question'
                + (unanswered === 1 ? '' : 's') + '. Finish anyway?')) return;
            finish(false);
            return;
        }
        session.index += 1;
        saveSession();
        renderQuestion('next');
    }

    function handleKeyboard(event) {
        if (views.test.hidden) return;
        if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;

        if (/^[1-4]$/.test(event.key)) {
            var optionIndex = Number(event.key) - 1;
            if (optionIndex < questions()[session.index].options.length) {
                event.preventDefault();
                choose(optionIndex);
            }
            return;
        }
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            dom.nextBtn.click();
        }
        if (event.key === 'ArrowLeft' && !dom.backBtn.disabled) {
            event.preventDefault();
            dom.backBtn.click();
        }
    }

    function startTimer() {
        stopTimer();
        tick();
        timerId = window.setInterval(tick, 250);
    }

    function stopTimer() {
        if (timerId !== null) {
            window.clearInterval(timerId);
            timerId = null;
        }
    }

    function tick() {
        if (!session) {
            stopTimer();
            return;
        }
        var remaining = remainingSeconds();
        dom.timer.textContent = formatClock(remaining);
        dom.timer.classList.toggle('urgent', remaining <= 60);
        if (remaining <= 0) {
            stopTimer();
            finish(true);
        }
    }

    function remainingSeconds() {
        if (!session) return 0;
        return Math.max(0, Math.ceil((session.startedAt + TEST_SECONDS * 1000 - Date.now()) / 1000));
    }

    function finish(timeUp) {
        if (!session || !SCORING) return;
        stopTimer();

        var scored = SCORING.scoreAnswers(session.answers, questions());
        var used = Math.min(TEST_SECONDS, Math.max(0, Math.round((Date.now() - session.startedAt) / 1000)));

        result = {
            raw: scored.raw,
            total: scored.total,
            iq: scored.iq,
            percentile: scored.percentile,
            band: scored.band,
            sections: scored.sections,
            used: used,
            timeUp: Boolean(timeUp),
            finishedAt: Date.now()
        };

        removeStore(SESSION_KEY);
        session = null;
        writeStore(RESULT_KEY, JSON.stringify(result));
        paymentOpened = false;
        processing = false;
        renderPaywall();
        show('paywall');
    }

    function renderPaywall() {
        if (!result) return;
        dom.paywallTitle.textContent = result.timeUp ? 'Time is up. Your report is ready.' : 'Unlock your full report.';
        dom.paywallLede.textContent = result.timeUp
            ? 'The 10 minutes ended, and your answers are scored. The report stays locked until you unlock it.'
            : 'Your answers are scored. The report stays locked until you unlock it.';
        dom.priceLabel.textContent = PRICE;
        dom.payBtn.textContent = 'Unlock report for ' + PRICE;
        dom.payBtn.disabled = false;
        dom.payStatus.hidden = true;
        dom.payStatus.textContent = '';
        dom.testMode.hidden = Boolean(CONFIG.paymentLink);
        paymentOpened = false;
        processing = false;
    }

    function handlePayment() {
        if (!result || processing) return;

        if (CONFIG.paymentLink) {
            if (paymentOpened) {
                unlock();
                return;
            }
            window.open(CONFIG.paymentLink, '_blank', 'noopener');
            paymentOpened = true;
            dom.payBtn.textContent = 'I have paid, show my report';
            dom.payStatus.textContent = 'Payment opened in a new tab. After it completes, come back and press the button above.';
            dom.payStatus.hidden = false;
            return;
        }

        processing = true;
        dom.payBtn.disabled = true;
        dom.payBtn.textContent = 'Processing payment...';
        window.setTimeout(function () {
            processing = false;
            unlock();
        }, 1600);
    }

    function unlock() {
        if (!result) return;
        try {
            sessionStorage.setItem(UNLOCK_KEY, String(result.finishedAt));
        } catch (error) {
            void error;
        }
        renderResult();
        show('result');
    }

    function renderResult() {
        dom.iqScore.dataset.value = String(result.iq);
        dom.iqScore.textContent = String(result.iq);
        dom.bandLabel.textContent = result.band;
        dom.percentile.textContent = 'Estimated percentile: ' + ordinal(result.percentile);
        dom.rawScore.textContent = result.raw + ' of ' + result.total + ' correct';
        dom.timeUsed.textContent = formatDuration(result.used);
        dom.percentileShort.textContent = ordinal(result.percentile);
        dom.interpretation.textContent = interpretationFor(result.band);

        dom.sectionList.innerHTML = '';
        result.sections.forEach(function (section) {
            var row = document.createElement('div');
            row.className = 'section-row';

            var name = document.createElement('span');
            name.className = 'section-name';
            name.textContent = section.name;

            var meter = document.createElement('div');
            meter.className = 'meter';
            var fill = document.createElement('span');
            fill.style.width = (section.correct / section.total * 100) + '%';
            meter.appendChild(fill);

            var score = document.createElement('span');
            score.className = 'section-score';
            score.textContent = section.correct + ' / ' + section.total;

            row.appendChild(name);
            row.appendChild(meter);
            row.appendChild(score);
            dom.sectionList.appendChild(row);
        });

        if (window.IQMotion) IQMotion.result();
    }

    function interpretationFor(band) {
        switch (band) {
            case 'Very superior':
                return 'An exceptional result. You solved difficult patterns quickly and kept accuracy high across most sections.';
            case 'Superior':
                return 'A strong result. You handled complex sequences and logic well, with only a few misses.';
            case 'High average':
                return 'An above average result. You read most patterns correctly and stayed steady under the time limit.';
            case 'Average':
                return 'A balanced result. You solved a good share of the questions, with room to gain in the sections below.';
            case 'Low average':
                return 'A developing result. Some sections landed well. Look at the breakdown to see where speed or accuracy slipped.';
            case 'Borderline':
                return 'This attempt landed in the lower range. The section breakdown shows where to practice next.';
            default:
                return 'This attempt landed in the early range. A practice test measures this attempt, not your limit. Try again when you are rested.';
        }
    }

    function retake() {
        if (!window.confirm('Start a new test? Your current report will be cleared.')) return;
        clearResultState();
        dom.ageError.hidden = true;
        show('age');
    }

    function leavePaywall() {
        if (!window.confirm('Leave this report and return to the start?')) return;
        clearResultState();
        dom.resumeBox.hidden = true;
        show('home');
    }

    function clearResultState() {
        result = null;
        removeStore(RESULT_KEY);
        try {
            sessionStorage.removeItem(UNLOCK_KEY);
        } catch (error) {
            void error;
        }
        removeStore(SESSION_KEY);
    }

    function saveSession() {
        if (session) writeStore(SESSION_KEY, JSON.stringify(session));
    }

    function readSessionUnlock() {
        try {
            return sessionStorage.getItem(UNLOCK_KEY);
        } catch (error) {
            return null;
        }
    }

    function readStore(key) {
        try {
            return localStorage.getItem(key);
        } catch (error) {
            return null;
        }
    }

    function writeStore(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (error) {
            void error;
        }
    }

    function removeStore(key) {
        try {
            localStorage.removeItem(key);
        } catch (error) {
            void error;
        }
    }

    function formatClock(seconds) {
        var total = Math.max(0, seconds);
        var minutes = Math.floor(total / 60);
        var rest = total % 60;
        return minutes + ':' + (rest < 10 ? '0' : '') + rest;
    }

    function formatDuration(seconds) {
        var total = Math.max(0, seconds);
        var minutes = Math.floor(total / 60);
        var rest = total % 60;
        return minutes + ':' + (rest < 10 ? '0' : '') + rest;
    }

    function ordinal(number) {
        var value = Math.round(number);
        var mod100 = value % 100;
        if (mod100 >= 11 && mod100 <= 13) return value + 'th';
        switch (value % 10) {
            case 1: return value + 'st';
            case 2: return value + 'nd';
            case 3: return value + 'rd';
            default: return value + 'th';
        }
    }
}());
