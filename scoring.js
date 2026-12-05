(function (root) {
    'use strict';

    var MEAN = 16;
    var SD = 4.5;
    var IQ_SD = 15;

    function normalCdf(z) {
        var t = 1 / (1 + 0.2316419 * Math.abs(z));
        var density = 0.3989423 * Math.exp(-0.5 * z * z);
        var area = density * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
        return z > 0 ? 1 - area : area;
    }

    function bandFor(iq) {
        if (iq >= 130) return 'Very superior';
        if (iq >= 120) return 'Superior';
        if (iq >= 110) return 'High average';
        if (iq >= 90) return 'Average';
        if (iq >= 80) return 'Low average';
        if (iq >= 70) return 'Borderline';
        return 'Low';
    }

    function scoreAnswers(answers, questions) {
        var raw = 0;
        var sections = new Map();

        questions.forEach(function (question, index) {
            if (!sections.has(question.section)) {
                sections.set(question.section, { name: question.section, correct: 0, total: 0 });
            }
            var entry = sections.get(question.section);
            entry.total += 1;
            if (answers[index] === question.correct) {
                raw += 1;
                entry.correct += 1;
            }
        });

        var z = (raw - MEAN) / SD;
        var percentile = Math.min(99, Math.max(1, Math.round(normalCdf(z) * 100)));
        var iq = Math.min(145, Math.max(55, Math.round(100 + IQ_SD * z)));

        return {
            raw: raw,
            total: questions.length,
            iq: iq,
            percentile: percentile,
            band: bandFor(iq),
            sections: Array.from(sections.values())
        };
    }

    var api = { MEAN: MEAN, SD: SD, normalCdf: normalCdf, bandFor: bandFor, scoreAnswers: scoreAnswers };

    if (typeof module === 'object' && module.exports) module.exports = api;
    root.IQScoring = api;
}(typeof window !== 'undefined' ? window : globalThis));
