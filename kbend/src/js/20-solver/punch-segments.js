/* 20-solver: подбор набора секций сегментного пуансона Durma под внутренний просвет по Z. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var constants = KB.core.constants;

    // Подбирает минимальное число стандартных секций для набора targetWidth (кратно 5 мм)
    // с использованием динамического программирования по доступному инвентарю.
    function packStandardSections(targetWidth, inventory) {
        var target = Math.floor(targetWidth / 5) * 5;
        if (target <= 0) return [];

        // Собираем плоский список доступных секций (если длина большая > 1200 мм,
        // дополняем стандартными секциями по 300 мм для длинных гибов до 4050 мм).
        var pool = [];
        for (var i = 0; i < inventory.length; i++) {
            var item = inventory[i];
            var cnt = item.count;
            if (item.width === 300 && target > 1000) {
                cnt = Math.max(cnt, Math.ceil(target / 300) + 1);
            }
            for (var c = 0; c < cnt; c++) {
                pool.push(item.width);
            }
        }
        pool.sort(function (a, b) { return b - a; });

        var maxStep = Math.floor(target / 5);
        // dp[s] = минимальное число секций для суммы s*5
        var dp = new Int32Array(maxStep + 1);
        var prevSum = new Int32Array(maxStep + 1);
        var chosenVal = new Int32Array(maxStep + 1);
        for (var s = 1; s <= maxStep; s++) {
            dp[s] = 1e9;
            prevSum[s] = -1;
            chosenVal[s] = 0;
        }
        dp[0] = 0;

        for (var p = 0; p < pool.length; p++) {
            var w = pool[p];
            var step = Math.round(w / 5);
            if (step <= 0 || step > maxStep) continue;
            for (var cur = maxStep; cur >= step; cur--) {
                var cand = dp[cur - step] + 1;
                if (cand < dp[cur]) {
                    dp[cur] = cand;
                    prevSum[cur] = cur - step;
                    chosenVal[cur] = w;
                }
            }
        }

        // Ищем наибольшую достижимую ширину <= target
        var best = maxStep;
        while (best > 0 && dp[best] >= 1e9) best--;
        if (best <= 0) return null;

        var result = [];
        var idx = best;
        while (idx > 0) {
            result.push(chosenVal[idx]);
            idx = prevSum[idx];
        }
        result.sort(function (a, b) { return b - a; });
        return result;
    }

    function formatPlanLabel(segments, totalWidth) {
        if (!segments || segments.length === 0) return '—';
        var parts = segments.map(function (seg) {
            if (seg.type === 'horn_left') return 'РогЛ(' + seg.width + ')';
            if (seg.type === 'horn_right') return 'РогП(' + seg.width + ')';
            return String(seg.width);
        });
        return parts.join(' + ') + ' = ' + totalWidth + ' мм';
    }

    // Основная функция подбора секций пуансона.
    // requiredSpanMm: длина линии активного гиба (от -L/2 до +L/2).
    // clearanceWindow: { zMin, zMax, constrainedLeft, constrainedRight, needLeftHorn, needRightHorn }
    function selectPunchSegments(requiredSpanMm, clearanceWindow, options) {
        var opts = options || {};
        var minClearance = (opts.minClearanceMm !== undefined) ? opts.minClearanceMm : 1.5;
        var maxUnderhang = (opts.maxUnderhangMm !== undefined) ? opts.maxUnderhangMm : 6.0;
        var inventory = opts.inventory || constants.punchStandardInventory;
        var horns = constants.punchHornSpecs;

        var win = clearanceWindow || {
            zMin: -Infinity,
            zMax: Infinity,
            constrainedLeft: false,
            constrainedRight: false,
            needLeftHorn: false,
            needRightHorn: false
        };

        var span = Math.max(10, Number(requiredSpanMm) || 10);
        var halfSpan = span * 0.5;

        // Границы допустимой зоны для пуансона с учётом зазора до поднятых стенок
        var safeZMin = win.constrainedLeft  ? (win.zMin + minClearance) : -Infinity;
        var safeZMax = win.constrainedRight ? (win.zMax - minClearance) : Infinity;

        // Если ограничений с обеих сторон нет — пуансон может быть чуть длиннее гиба (удобный запас)
        if (!win.constrainedLeft && !win.constrainedRight) {
            var desiredFree = Math.ceil(span / 5) * 5;
            if (desiredFree < 10) desiredFree = 10;
            var freeWidths = packStandardSections(desiredFree, inventory);
            if (!freeWidths) {
                return { ok: false, totalWidth: 0, zStart: 0, zEnd: 0, segments: [], label: '—', reason: 'Не удалось подобрать секции пуансона' };
            }
            var freeTotal = freeWidths.reduce(function (a, b) { return a + b; }, 0);
            var segsFree = [];
            var zCursor = -freeTotal * 0.5;
            for (var fi = 0; fi < freeWidths.length; fi++) {
                var fw = freeWidths[fi];
                segsFree.push({ width: fw, type: 'std', zStart: zCursor, zEnd: zCursor + fw, zCenter: zCursor + fw * 0.5 });
                zCursor += fw;
            }
            return {
                ok: true,
                isSegmented: false,
                totalWidth: freeTotal,
                zStart: -freeTotal * 0.5,
                zEnd: freeTotal * 0.5,
                clearanceLeft: Infinity,
                clearanceRight: Infinity,
                segments: segsFree,
                label: formatPlanLabel(segsFree, freeTotal)
            };
        }

        // Определяем целевое окно [boxMin, boxMax]
        var boxMin = win.constrainedLeft  ? safeZMin : Math.min(-halfSpan, safeZMax - span);
        var boxMax = win.constrainedRight ? safeZMax : Math.max(halfSpan, safeZMin + span);
        var availWidth = boxMax - boxMin;

        if (availWidth < 10) {
            return {
                ok: false,
                totalWidth: 0,
                zStart: 0,
                zEnd: 0,
                segments: [],
                label: '—',
                reason: 'Просвет между стенками (' + Math.max(0, availWidth).toFixed(1) + ' мм) меньше мин. секции 10 мм'
            };
        }

        // Если нужны рогатые секции (нависающие внутренние отбортовки)
        var useLeftHorn = !!win.needLeftHorn && win.constrainedLeft;
        var useRightHorn = !!win.needRightHorn && win.constrainedRight;
        var hornSum = (useLeftHorn ? horns.left.width : 0) + (useRightHorn ? horns.right.width : 0);

        // Если просвет меньше суммы требуемых рогов, но нависание неглубокое — пробуем без рога,
        // иначе честно сообщаем, что рогатые секции не влезают.
        if (hornSum > availWidth) {
            return {
                ok: false,
                totalWidth: 0,
                zStart: 0,
                zEnd: 0,
                segments: [],
                label: '—',
                reason: 'Просвет (' + availWidth.toFixed(1) + ' мм) недостаточен для рогатых секций (' + hornSum + ' мм)'
            };
        }

        // Целевая ширина набора: не больше availWidth и не больше span + небольшой запас, если одна сторона свободна
        var maxTarget = (win.constrainedLeft && win.constrainedRight)
            ? Math.min(availWidth, span)
            : Math.min(availWidth, Math.ceil(span / 5) * 5);

        var middleTarget = Math.max(0, maxTarget - hornSum);
        var middleWidths = middleTarget >= 10 ? packStandardSections(middleTarget, inventory) : [];
        if (middleWidths === null) middleWidths = [];

        var assembled = [];
        if (useLeftHorn) assembled.push({ width: horns.left.width, type: 'horn_left' });
        for (var mi = 0; mi < middleWidths.length; mi++) {
            assembled.push({ width: middleWidths[mi], type: 'std' });
        }
        if (useRightHorn) assembled.push({ width: horns.right.width, type: 'horn_right' });

        if (assembled.length === 0) {
            return {
                ok: false,
                totalWidth: 0,
                zStart: 0,
                zEnd: 0,
                segments: [],
                label: '—',
                reason: 'Нет подходящей комбинации секций для просвета ' + availWidth.toFixed(1) + ' мм'
            };
        }

        var totalW = 0;
        for (var ai = 0; ai < assembled.length; ai++) totalW += assembled[ai].width;

        // Позиционируем набор максимально близко к центру гиба (0), не выходя за [safeZMin, safeZMax]
        var zStart, zEnd;
        if (win.constrainedLeft && win.constrainedRight) {
            var winCenter = (boxMin + boxMax) * 0.5;
            zStart = winCenter - totalW * 0.5;
            zEnd = winCenter + totalW * 0.5;
        } else if (win.constrainedLeft) {
            zStart = Math.max(safeZMin, -totalW * 0.5);
            zEnd = zStart + totalW;
        } else {
            zEnd = Math.min(safeZMax, totalW * 0.5);
            zStart = zEnd - totalW;
        }

        // Проверка: не остаётся ли слишком большой недогиб по краям линии гиба
        var underLeft = Math.max(0, zStart - (-halfSpan));
        var underRight = Math.max(0, halfSpan - zEnd);
        if (underLeft > maxUnderhang || underRight > maxUnderhang) {
            return {
                ok: false,
                totalWidth: totalW,
                zStart: zStart,
                zEnd: zEnd,
                segments: [],
                label: '—',
                reason: 'Набор секций (' + totalW + ' мм) слишком узок для гиба ' + span.toFixed(0) + ' мм'
            };
        }

        var cursor = zStart;
        var finalSegments = assembled.map(function (s) {
            var item = {
                width: s.width,
                type: s.type,
                zStart: cursor,
                zEnd: cursor + s.width,
                zCenter: cursor + s.width * 0.5
            };
            cursor += s.width;
            return item;
        });

        return {
            ok: true,
            isSegmented: true,
            totalWidth: totalW,
            zStart: zStart,
            zEnd: zEnd,
            clearanceLeft: win.constrainedLeft ? (zStart - win.zMin) : Infinity,
            clearanceRight: win.constrainedRight ? (win.zMax - zEnd) : Infinity,
            segments: finalSegments,
            label: formatPlanLabel(finalSegments, totalW)
        };
    }

    KB.solver = KB.solver || {};
    KB.solver.punchSegments = Object.freeze({
        packStandardSections: packStandardSections,
        selectPunchSegments: selectPunchSegments
    });
})(typeof window !== 'undefined' ? window : globalThis);
