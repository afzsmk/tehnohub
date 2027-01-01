/* 10-model: геометрия гибки и развёртка. Без DOM и Three.js. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var constants = KB.core.constants;
    var materialData = constants.materialData;
    var availableDies = constants.availableDies;
    var minDieAngle = 60;

    // Проверяем угол между полками под нагрузкой, не поворот листа.
    function angleProblem(geom, bends, fixedDieAngle) {
        for (var i = 0; i < bends.length; i++) {
            var angle = bends[i].angle;
            var prefix = 'Гиб ' + (i + 1) + ': ';
            if (!Number.isFinite(angle) || angle < minDieAngle || angle > 170) {
                return prefix + 'угол вне диапазона 60–170°';
            }
            var dieAngle = fixedDieAngle || (angle < 85 ? minDieAngle : 85);
            var loaded = geom.bends[i].loadedAngle ?? (angle - geom.bends[i].springbackDeg);
            if (!Number.isFinite(loaded) || loaded <= dieAngle) {
                return prefix + 'для матрицы ' + dieAngle + '° нет запаса на пружинение';
            }
            if (dieAngle === minDieAngle && geom.V === 50) {
                return prefix + 'на матрице 60° нет ручья V50';
            }
        }
        return '';
    }

    function clampBendAngle(angle) {
        return Math.min(170, Math.max(10, angle));
    }

    function getBendAngles(bends) {
        return (bends || []).map(function (bend) {
            return 180 - clampBendAngle(bend.angle);
        });
    }

    function getExternalAngles(bends) {
        return (bends || []).map(function (bend) {
            return bend.angle;
        });
    }

    function getAirRadius(V, S, matKey) {
        var Rm = materialData[matKey].Rm;
        var baseRi = 0.156 * V * Math.pow(S / (V / 8), -0.2);
        return baseRi * Math.pow(Rm / 400, 0.15);
    }

    function getKFactor(Ri, S) {
        var ratio = Ri / S;
        var table = [
            { r: 0.5, k: 0.28 }, { r: 0.8, k: 0.32 }, { r: 1.0, k: 0.35 },
            { r: 1.5, k: 0.40 }, { r: 2.0, k: 0.43 }, { r: 3.0, k: 0.46 },
            { r: 4.0, k: 0.48 }, { r: 5.0, k: 0.49 }
        ];
        if (ratio <= table[0].r) return table[0].k;
        if (ratio >= table[table.length - 1].r) return table[table.length - 1].k;
        for (var i = 0; i < table.length - 1; i++) {
            if (ratio >= table[i].r && ratio <= table[i + 1].r) {
                var t = (ratio - table[i].r) / (table[i + 1].r - table[i].r);
                return table[i].k + t * (table[i + 1].k - table[i].k);
            }
        }
        return 0.4;
    }

    function getSpringbackAngle(desiredBendDeg, Ri, S, matKey) {
        var mat = materialData[matKey];
        var rad = desiredBendDeg * Math.PI / 180;
        var deltaRad = (3 * mat.Rm * Ri) / (mat.E * S) * rad;
        return deltaRad * 180 / Math.PI;
    }

    function getAngleForceFactor(externalAngleDeg) {
        var a = externalAngleDeg;
        if (a < 90) return 1 + (90 - a) * 0.012;
        if (a > 90) return Math.max(0.5, 1 - (a - 90) * 0.008);
        return 1.0;
    }

    function getMinFlange(V, S, externalAngleDeg, R, K) {
        var r = (R !== null && R !== undefined) ? R : S;
        var k = (K !== undefined) ? K : 0.42;
        var bendDeg = 180 - Math.min(175, Math.max(5, externalAngleDeg));
        var rad = bendDeg * Math.PI / 180;
        var ossb = (r + S) * Math.tan(rad / 2);
        var ba = Math.PI * (r + k * S) * (bendDeg / 180);
        var bdOver2 = Math.max(0, ossb - ba / 2);
        return (V / 2) + 3 + bdOver2;
    }

    function autoSelectDie(matKey, S) {
        var bestV = availableDies[availableDies.length - 1];
        var bestScore = Infinity;
        var mat = materialData[matKey];
        for (var i = 0; i < availableDies.length; i++) {
            var V = availableDies[i];
            var Ri = getAirRadius(V, S, matKey);
            if (Ri / S < mat.minRiS) continue;
            var idealV = matKey === 'stainless' ? 10 * S : 8 * S;
            var score = Math.abs(V - idealV);
            if (score < bestScore) { bestScore = score; bestV = V; }
        }
        if (bestScore === Infinity) bestV = availableDies[availableDies.length - 1];
        return bestV;
    }

    function calculate(input) {
        if (!input) return null;

        var matKey = input.materialKey || input.matKey;
        var S = (input.thickness !== undefined) ? input.thickness : input.S;
        var bends = Array.isArray(input.bends) ? input.bends : [];
        var bendAngles = Array.isArray(input.bendAngles)
            ? input.bendAngles.slice()
            : getBendAngles(bends);

        if (S <= 0) return null;

        var manualDie = null;
        if (Object.prototype.hasOwnProperty.call(input, 'manualDie')) manualDie = input.manualDie;
        else if (Object.prototype.hasOwnProperty.call(input, 'die')) manualDie = input.die;

        var V;
        if (manualDie !== null && manualDie !== undefined) V = manualDie;
        else V = autoSelectDie(matKey, S);

        var R = getAirRadius(V, S, matKey);
        var K = getKFactor(R, S);
        var method = input.method === "nominal" ? "nominal" : "legacy";
        var bendData = bendAngles.map(function (bendDeg) {
            var springbackDeg = getSpringbackAngle(bendDeg, R, S, matKey);
            var loadBendDeg = bendDeg + springbackDeg;
            var allowanceDeg = method === "nominal" ? bendDeg : Math.max(0.1,bendDeg-springbackDeg);
            var rad = allowanceDeg * Math.PI / 180;
            var BA = Math.PI * (R + K * S) * (allowanceDeg / 180);
            var OSSB = (R + S) * Math.tan(rad / 2);
            var BD = 2 * OSSB - BA;
            return { allowanceDeg, finishedAngle:180-bendDeg, loadedAngle:180-loadBendDeg, bendAngleDeg: bendDeg, loadBendDeg: loadBendDeg, springbackDeg: springbackDeg, OSSB: OSSB, BA: BA, BD: BD };
        });

        return { method, matKey: matKey, S: S, V: V, R: R, K: K, bends: bendData };
    }

    function computeFlatLength(geom, dims) {
        if (!geom || dims.segments.length === 0) return 0;
        var totalBD = geom.bends.reduce(function (sum, bend) {
            return sum + bend.BD;
        }, 0);
        var sumExt = dims.segments.reduce(function (sum, segment) {
            return sum + segment.length;
        }, 0);
        return Math.max(0, sumExt - totalBD);
    }

    function getSegmentNetLengthAtAngles(geom, dims, formedAngles, segIdx, activeBendIdx, progress) {
        var seg = dims.segments[segIdx];
        var leftOSSB = 0, rightOSSB = 0, prevDeltaL = 0, nextDeltaL = 0;
        if (segIdx < geom.bends.length) leftOSSB = geom.bends[segIdx].OSSB;
        if (segIdx > 0 && segIdx - 1 < geom.bends.length) rightOSSB = geom.bends[segIdx - 1].OSSB;

        var angleAt = function (bendIdx) {
            return bendIdx === activeBendIdx
                ? geom.bends[bendIdx].bendAngleDeg * progress
                : (formedAngles[bendIdx] || 0);
        };

        if (segIdx > 0 && segIdx - 1 < geom.bends.length) {
            var bendIdx = segIdx - 1;
            var bend = geom.bends[bendIdx];
            var target = bend.bendAngleDeg;
            var current = angleAt(bendIdx);
            var ratio = target > 0 ? Math.min(1, Math.max(0, current / target)) : 0;
            prevDeltaL = 0.5 * (1 - ratio) * (bend.BA || (bend.OSSB * 2) || 0.1);
        }
        if (segIdx < geom.bends.length) {
            var bendIdx2 = segIdx;
            var bend2 = geom.bends[bendIdx2];
            var target2 = bend2.bendAngleDeg;
            var current2 = angleAt(bendIdx2);
            var ratio2 = target2 > 0 ? Math.min(1, Math.max(0, current2 / target2)) : 0;
            nextDeltaL = 0.5 * (1 - ratio2) * (bend2.BA || (bend2.OSSB * 2) || 0.1);
        }
        return Math.max(0, seg.length - leftOSSB - rightOSSB + prevDeltaL + nextDeltaL);
    }

    KB.model = KB.model || {};
    KB.model.geometry = Object.freeze({
        minDieAngle: minDieAngle,
        angleProblem: angleProblem,
        clampBendAngle: clampBendAngle,
        getBendAngles: getBendAngles,
        getExternalAngles: getExternalAngles,
        getAirRadius: getAirRadius,
        getKFactor: getKFactor,
        getSpringbackAngle: getSpringbackAngle,
        getAngleForceFactor: getAngleForceFactor,
        getMinFlange: getMinFlange,
        autoSelectDie: autoSelectDie,
        calculate: calculate,
        computeFlatLength: computeFlatLength,
        getSegmentNetLengthAtAngles: getSegmentNetLengthAtAngles
    });
})(typeof window !== 'undefined' ? window : globalThis);
