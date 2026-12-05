(function () {
    'use strict';

    var reduce = false;
    try {
        reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (error) {
        reduce = false;
    }

    var booted = false;
    var observer = null;
    var scoreFrame = 0;

    function init() {
        if (reduce) {
            document.documentElement.classList.add('reduced-motion');
            return;
        }
        document.documentElement.classList.add('motion');
        setupReveal();
        setupMagnetic();
        setupRipples();
        window.requestAnimationFrame(function () {
            booted = true;
        });
    }

    function enter(view) {
        if (reduce || !view || !booted) return;
        view.classList.remove('view-enter');
        void view.offsetWidth;
        view.classList.add('view-enter');
        window.setTimeout(function () {
            view.classList.remove('view-enter');
        }, 800);
    }

    function revealSelectors() {
        return '#view-home .block h2, #view-home .coverage-row, #view-home .steps li';
    }

    function setupReveal() {
        if (!('IntersectionObserver' in window)) return;
        observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
        refresh();
    }

    function refresh() {
        if (reduce || !observer) return;
        document.querySelectorAll(revealSelectors()).forEach(function (node) {
            if (node.classList.contains('is-visible')) return;
            var siblings = node.parentNode ? Array.prototype.slice.call(node.parentNode.children) : [];
            var index = Math.max(0, siblings.indexOf(node));
            node.style.transitionDelay = Math.min(index * 55, 330) + 'ms';
            node.classList.add('will-reveal');
            observer.observe(node);
        });
    }

    function setupMagnetic() {
        document.querySelectorAll('.button.primary').forEach(function (button) {
            button.addEventListener('pointermove', function (event) {
                if (event.pointerType !== 'mouse' || button.disabled) return;
                var rect = button.getBoundingClientRect();
                var dx = (event.clientX - (rect.left + rect.width / 2)) / rect.width;
                var dy = (event.clientY - (rect.top + rect.height / 2)) / rect.height;
                button.style.setProperty('--mx', (dx * 4).toFixed(2) + 'px');
                button.style.setProperty('--my', (dy * 3).toFixed(2) + 'px');
            });
            button.addEventListener('pointerleave', function () {
                button.style.setProperty('--mx', '0px');
                button.style.setProperty('--my', '0px');
            });
        });
    }

    function setupRipples() {
        document.addEventListener('pointerdown', function (event) {
            var target = event.target.closest ? event.target.closest('.button, .option') : null;
            if (!target || target.disabled || event.button !== 0) return;
            var rect = target.getBoundingClientRect();
            var size = Math.max(rect.width, rect.height) * 1.1;
            var ripple = document.createElement('span');
            ripple.className = 'ripple';
            ripple.style.width = size + 'px';
            ripple.style.height = size + 'px';
            ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
            ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
            target.appendChild(ripple);
            ripple.addEventListener('animationend', function () {
                ripple.remove();
            });
        }, { passive: true });
    }

    function question(article, options, direction) {
        if (reduce || !article) return;
        article.dataset.dir = direction === 'prev' ? 'prev' : 'next';
        Array.prototype.forEach.call(options || [], function (option, index) {
            option.style.setProperty('--i', String(index));
        });
        article.classList.remove('is-entering');
        void article.offsetWidth;
        article.classList.add('is-entering');
        window.clearTimeout(article._enterTimer);
        article._enterTimer = window.setTimeout(function () {
            article.classList.remove('is-entering');
        }, 780);

        var top = document.querySelector('.test-top');
        if (top) {
            top.classList.remove('is-entering');
            void top.offsetWidth;
            top.classList.add('is-entering');
            window.clearTimeout(top._enterTimer);
            top._enterTimer = window.setTimeout(function () {
                top.classList.remove('is-entering');
            }, 500);
        }
    }

    function pick(option) {
        if (reduce || !option) return;
        option.classList.remove('is-picked');
        void option.offsetWidth;
        option.classList.add('is-picked');
        window.setTimeout(function () {
            option.classList.remove('is-picked');
        }, 460);
    }

    function result() {
        if (reduce) return;

        var scoreEl = document.getElementById('iqScore');
        var target = scoreEl ? Number(scoreEl.dataset.value) : NaN;
        if (scoreEl && isFinite(target)) {
            window.cancelAnimationFrame(scoreFrame);
            var started = null;
            var duration = 1250;
            scoreEl.textContent = '0';
            var tick = function (now) {
                if (started === null) started = now;
                var p = Math.min(1, (now - started) / duration);
                var eased = 1 - Math.pow(1 - p, 4);
                scoreEl.textContent = String(Math.round(target * eased));
                if (p < 1) {
                    scoreFrame = window.requestAnimationFrame(tick);
                } else {
                    scoreEl.textContent = String(target);
                }
            };
            scoreFrame = window.requestAnimationFrame(tick);
        }

        var shell = document.querySelector('.result-shell');
        if (shell) {
            shell.classList.remove('is-live');
            void shell.offsetWidth;
            shell.classList.add('is-live');
        }

        document.querySelectorAll('#sectionList .meter span').forEach(function (fill) {
            var targetWidth = fill.style.width;
            fill.style.width = '0%';
            window.setTimeout(function () {
                fill.style.width = targetWidth;
            }, 160);
        });
    }

    window.IQMotion = {
        init: init,
        enter: enter,
        refresh: refresh,
        question: question,
        pick: pick,
        result: result
    };
}());
