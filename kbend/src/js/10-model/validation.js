/* 10-model: проверки полок, ручьёв, углов и усилий (1D-профиль + 3D-дерево). Без DOM и Three.js. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var geometry = KB.model.geometry;
    var materialData = KB.core.constants.materialData;

    function validate(geom, dims, forces) {
        if (!geom) return [];
        var S = geom.S, V = geom.V, R = geom.R;
        var mat = materialData[geom.matKey];
        var messages = [];
        var data = forces || {};
        var forceTon = Number(data.forceTon) || 0;
        var forcePerMeter = Number(data.forcePerMeter) || 0;

        if (R / S < mat.minRiS) {
            messages.push({
                text: '⚠️ Ri/S = ' + (R / S).toFixed(2) + ' меньше допустимого ' + mat.minRiS + ' (риск трещин)',
                fixes: []
            });
        }

        var segs = dims.segments;
        var bd = dims.bends;
        for (var i = 0; i < segs.length; i++) {
            var extAngle = (i < bd.length) ? bd[i].angle : (i > 0 ? bd[i - 1].angle : 90);
            var minF = geometry.getMinFlange(V, S, extAngle, geom.R, geom.K);
            if (segs[i].length < minF - 0.001) {
                var label = (i === 0 || i === segs.length - 1) ? ('Полка ' + (i + 1)) : ('Сегмент ' + (i + 1));
                messages.push({
                    text: '⚠️ ' + label + ' (' + segs[i].length + ' мм) меньше мин. полки (' + minF.toFixed(1) + ' мм) — край висит в воздухе матрицы V' + V,
                    fixes: [{ match: minF.toFixed(1) + ' мм', field: 'seg_' + i, target: parseFloat(minF.toFixed(1)) }]
                });
            }
        }

        for (var j = 0; j < bd.length - 1; j++) {
            var leftOSSB = geom.bends[j] ? geom.bends[j].OSSB : 0;
            var rightOSSB = geom.bends[j + 1] ? geom.bends[j + 1].OSSB : 0;
            var midSeg = segs[j + 1];
            if (midSeg) {
                var minWeb = leftOSSB + rightOSSB + 1;
                if (midSeg.length < minWeb - 0.001) {
                    messages.push({
                        text: '⚠️ Сегмент ' + (j + 2) + ' (' + midSeg.length + ' мм) слишком узкий (min ' + minWeb.toFixed(1) + ' мм)',
                        fixes: [{ match: minWeb.toFixed(1) + ' мм', field: 'seg_' + (j + 1), target: parseFloat(minWeb.toFixed(1)) }]
                    });
                }
            }
        }

        if (forceTon > 175) {
            messages.push({ text: '❌ ПРЕВЫШЕНО УСИЛИЕ ПРЕССА! Макс. 175 т, требуется: ' + forceTon.toFixed(1) + ' т', fixes: [] });
        }
        if (forcePerMeter > 600) {
            messages.push({ text: '❌ ПРЕВЫШЕН ЛИМИТ ПУАНСОНА! Макс. 600 кН/м, текущее: ' + forcePerMeter.toFixed(0) + ' кН/м', fixes: [] });
        }
        if (forcePerMeter > 1000) {
            messages.push({ text: '❌ ПРЕВЫШЕН ЛИМИТ МАТРИЦЫ V' + V + '! Макс. 1000 кН/м, текущее: ' + forcePerMeter.toFixed(0) + ' кН/м', fixes: [] });
        }

        return messages;
    }

    function validateTree(tree, geom, flatPattern, forces) {
        if (!tree || !geom) return [];
        var S = geom.S, V = geom.V, R = geom.R;
        var mat = materialData[geom.matKey];
        var messages = [];
        var data = forces || {};
        var forceTon = Number(data.forceTon) || 0;
        var forcePerMeter = Number(data.forcePerMeter) || 0;

        if (R / S < mat.minRiS) {
            messages.push({
                text: '⚠️ Ri/S = ' + (R / S).toFixed(2) + ' меньше допустимого ' + mat.minRiS + ' (риск трещин)',
                fixes: []
            });
        }

        var bends = KB.model.tree.listBends(tree);
        for (var i = 0; i < bends.length; i++) {
            var b = bends[i];
            var minF = geometry.getMinFlange(V, S, b.angle, R, geom.K);
            if (b.flangeLength < minF - 0.001) {
                messages.push({
                    text: '⚠️ ' + b.label + ' (' + b.flangeLength + ' мм) меньше мин. полки (' + minF.toFixed(1) + ' мм) для V' + V,
                    fixes: [{ match: minF.toFixed(1) + ' мм', field: 'bendLen_' + b.bendId, target: parseFloat(minF.toFixed(1)) }]
                });
            }
            if (b.edgeLength < 10) {
                messages.push({
                    text: '⚠️ ' + b.label + ': ширина гиба ' + b.edgeLength.toFixed(1) + ' мм меньше минимальной секции пуансона 10 мм',
                    fixes: []
                });
            }
        }

        if (flatPattern && flatPattern.overlaps && flatPattern.overlaps.length > 0) {
            for (var k = 0; k < flatPattern.overlaps.length; k++) {
                var ov = flatPattern.overlaps[k];
                messages.push({
                    text: '❌ Наложение в 2D-развёртке: «' + ov.faceA + '» и «' + ov.faceB + '» (уменьшите длину или добавьте подрезку)',
                    fixes: []
                });
            }
        }

        if (forceTon > 175) {
            messages.push({ text: '❌ ПРЕВЫШЕНО УСИЛИЕ ПРЕССА! Макс. 175 т, требуется: ' + forceTon.toFixed(1) + ' т', fixes: [] });
        }
        if (forcePerMeter > 600) {
            messages.push({ text: '❌ ПРЕВЫШЕН ЛИМИТ ПУАНСОНА! Макс. 600 кН/м, текущее: ' + forcePerMeter.toFixed(0) + ' кН/м', fixes: [] });
        }
        if (forcePerMeter > 1000) {
            messages.push({ text: '❌ ПРЕВЫШЕН ЛИМИТ МАТРИЦЫ V' + V + '! Макс. 1000 кН/м, текущее: ' + forcePerMeter.toFixed(0) + ' кН/м', fixes: [] });
        }

        return messages;
    }

    KB.model = KB.model || {};
    KB.model.validation = Object.freeze({
        validate: validate,
        validateTree: validateTree
    });
})(typeof window !== 'undefined' ? window : globalThis);
