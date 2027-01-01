/* 40-ui: результаты расчёта, предупреждения и пояснение развёртки (1D + 3D коробочка). */
(function (KB) {
    "use strict";

    let explanation = '';
    function formatMass(massKg) {
        if (!(massKg > 0)) return '—';
        return massKg >= 1.0 ? (massKg.toFixed(2) + ' кг') : (Math.round(massKg * 1000) + ' г');
    }

    function render(geom, dims, totalLen, totalBD, forceTon, messages, flatPattern, bendLength) {
        document.getElementById('resRadius').textContent = geom ? geom.R.toFixed(2) : '--';
        document.getElementById('resK').textContent = geom ? geom.K.toFixed(3) : '--';
        document.getElementById('resBD').textContent = totalBD > 0 ? totalBD.toFixed(3) : '--';
        if (flatPattern && flatPattern.bbox) {
            document.getElementById('resLength').textContent =
                flatPattern.bbox.width.toFixed(1) + '×' + flatPattern.bbox.height.toFixed(1);
        } else {
            document.getElementById('resLength').textContent = totalLen > 0 ? totalLen.toFixed(2) : '--';
        }
        document.getElementById('resForce').textContent = forceTon > 0 ? forceTon.toFixed(1) + ' т' : '--';

        var massChip = document.getElementById('partMassChip');
        if (massChip && geom) {
            var matInfo = KB.core && KB.core.constants && KB.core.constants.materialData[geom.matKey];
            var density = (matInfo && matInfo.density) ? matInfo.density : 7.85;
            var areaMm2 = (flatPattern && flatPattern.areaMm2 > 0)
                ? flatPattern.areaMm2
                : Math.max(0, (totalLen || 0) * (Number(bendLength) || 100));
            // объем в см³ = (areaMm2 * S) / 1000; масса в кг = (volCm3 * density) / 1000
            var massKg = (areaMm2 * geom.S * density) / 1e6;
            var areaDm2 = areaMm2 / 10000;
            massChip.textContent = '⚖ ' + formatMass(massKg) + ' · ' + areaDm2.toFixed(2) + ' дм²';
        }

        var warnDiv = document.getElementById('warningBox');
        if (messages.length) {
            warnDiv.innerHTML = messages.map(function (m) {
                var text = m.text;
                if (m.fixes) {
                    m.fixes.forEach(function (f) {
                        if (f.field) {
                            text = text.replace(f.match, '<span class="fix-link" data-field="' + f.field + '" data-value="' + f.target + '">' + f.match + '</span>');
                        }
                    });
                }
                return text;
            }).join(' · ');
            warnDiv.classList.add('warning-active');
        } else {
            warnDiv.innerHTML = '';
            warnDiv.classList.remove('warning-active');
        }

        if (flatPattern) {
            renderTreeExplanation(geom, flatPattern);
        } else {
            renderExplanation(geom, dims, totalLen);
            renderInnerIndicators(geom, dims);
        }
    }

    function renderTreeExplanation(geom, flatPattern) {
        if (!geom || !flatPattern) {
            explanation = '';
            return;
        }
        var bb = flatPattern.bbox;
        var lines = [];
        lines.push('Габарит 2D-развёртки: ' + bb.width.toFixed(2) + ' × ' + bb.height.toFixed(2) + ' мм');
        lines.push('Граней: ' + flatPattern.faces.length + ' · Гибов: ' + flatPattern.bendZones.length + ' · Вырез: ' + flatPattern.cornerRelief.type + ' (зазор ' + flatPattern.cornerRelief.gap + ' мм)');
        var totalBD = geom.bends.reduce(function (s, b) { return s + b.BD; }, 0);
        lines.push('Σ вычетов на гиб (BD): ' + totalBD.toFixed(2) + ' мм');
        explanation = lines.join(' · ');
    }

    function renderExplanation(geom, dims, totalLen) {
        if (!geom || totalLen <= 0 || dims.segments.length === 0) {
            explanation = '';
            return;
        }
        var bendGeom = geom.bends;
        var lines = [];

        var formula = 'Lразвёртки = ';
        var parts = [];
        for (var i = 0; i < dims.segments.length; i++) {
            var leftOSSB = 0;
            var rightOSSB = 0;
            if (i < bendGeom.length) leftOSSB = bendGeom[i].OSSB;
            if (i > 0 && i - 1 < bendGeom.length) rightOSSB = bendGeom[i - 1].OSSB;
            var netLen = dims.segments[i].length - leftOSSB - rightOSSB;
            parts.push(netLen.toFixed(2));
            if (i < bendGeom.length) {
                parts.push('BA' + (i + 1) + '(' + bendGeom[i].BA.toFixed(2) + ')');
            }
        }
        formula += parts.join(' + ') + ' = ' + totalLen.toFixed(2) + ' мм';
        lines.push(formula);

        var totalBD = bendGeom.reduce(function (sum, b) { return sum + b.BD; }, 0);
        var sumExt = dims.segments.reduce(function (sum, seg) { return sum + seg.length; }, 0);
        lines.push('Σ внешних полок: ' + sumExt.toFixed(2) + ' мм');
        lines.push('Σ всех вычетов (BD): ' + totalBD.toFixed(2) + ' мм');

        explanation = lines.join(' · ');
    }

    function renderInnerIndicators(geom, dims) {
        if (!geom) {
            for (var i = 0; i < 20; i++) {
                var hidden = document.getElementById('inner_seg_' + i);
                if (hidden) hidden.style.display = 'none';
            }
            return;
        }
        var bendGeom = geom.bends;
        for (var j = 0; j < dims.segments.length; j++) {
            var el = document.getElementById('inner_seg_' + j);
            if (!el) continue;
            var leftOSSB = 0;
            var rightOSSB = 0;
            if (j < bendGeom.length) leftOSSB = bendGeom[j].OSSB;
            if (j > 0 && j - 1 < bendGeom.length) rightOSSB = bendGeom[j - 1].OSSB;
            var inner = dims.segments[j].length - leftOSSB - rightOSSB;
            el.textContent = 'Плоск. ' + inner.toFixed(1);
            el.style.display = 'inline-block';
        }
    }

    KB.ui = KB.ui || {};
    KB.ui.results = Object.freeze({
        render: render,
        explanation: () => explanation,
        renderInnerIndicators: renderInnerIndicators
    });
})(window.KB = window.KB || {});
