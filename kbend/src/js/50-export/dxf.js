/* 50-export: DXF R12 развёртка (1D-профиль + 2D-контур коробочки) с таблицей слоёв и типов линий. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};

    function createLine(x1, y1, x2, y2, layer) {
        return '0\nLINE\n8\n' + layer + '\n10\n' + x1.toFixed(3) + '\n20\n' + y1.toFixed(3) + '\n30\n0.0\n11\n' + x2.toFixed(3) + '\n21\n' + y2.toFixed(3) + '\n31\n0.0\n';
    }

    function createArc(cx, cy, r, startAngleDeg, endAngleDeg, layer) {
        return '0\nARC\n8\n' + layer +
            '\n10\n' + cx.toFixed(3) +
            '\n20\n' + cy.toFixed(3) +
            '\n30\n0.0' +
            '\n40\n' + r.toFixed(3) +
            '\n50\n' + startAngleDeg.toFixed(3) +
            '\n51\n' + endAngleDeg.toFixed(3) + '\n';
    }

    function createCircle(cx, cy, r, layer) {
        return '0\nCIRCLE\n8\n' + layer + '\n10\n' + cx.toFixed(3) + '\n20\n' + cy.toFixed(3) + '\n30\n0.0\n40\n' + r.toFixed(3) + '\n';
    }

    // Полноценный заголовок DXF R12: миллиметры + таблица типов линий (CONTINUOUS, DASHED, DOT)
    // и слоёв (OUTLINE — белый сплошной, BEND_CENTER — красный штриховой, BEND_BOUNDARIES — серый пунктир).
    function dxfHeader() {
        var h = '';
        h += '0\nSECTION\n2\nHEADER\n';
        h += '9\n$ACADVER\n1\nAC1009\n';
        h += '9\n$INSUNITS\n70\n4\n';
        h += '9\n$MEASUREMENT\n70\n1\n';
        h += '9\n$LTSCALE\n40\n1.0\n';
        h += '0\nENDSEC\n';

        h += '0\nSECTION\n2\nTABLES\n';
        // Таблица типов линий (LTYPE)
        h += '0\nTABLE\n2\nLTYPE\n70\n3\n';
        h += '0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0.0\n';
        h += '0\nLTYPE\n2\nDASHED\n70\n0\n3\nDashed __ __ __\n72\n65\n73\n2\n40\n9.0\n49\n6.0\n49\n-3.0\n';
        h += '0\nLTYPE\n2\nDOT\n70\n0\n3\nDot . . . .\n72\n65\n73\n2\n40\n3.0\n49\n0.5\n49\n-2.5\n';
        h += '0\nENDTAB\n';

        // Таблица слоёв (LAYER)
        h += '0\nTABLE\n2\nLAYER\n70\n3\n';
        h += '0\nLAYER\n2\nOUTLINE\n70\n0\n62\n7\n6\nCONTINUOUS\n';
        h += '0\nLAYER\n2\nBEND_CENTER\n70\n0\n62\n1\n6\nDASHED\n';
        h += '0\nLAYER\n2\nBEND_BOUNDARIES\n70\n0\n62\n8\n6\nDOT\n';
        h += '0\nENDTAB\n';
        h += '0\nENDSEC\n';

        h += '0\nSECTION\n2\nENTITIES\n';
        return h;
    }

    function build(geom, dims, totalLen, bendLength) {
        if (!geom || !(totalLen > 0)) return null;

        var dxf = dxfHeader();
        dxf += createLine(0, 0, totalLen, 0, 'OUTLINE');
        dxf += createLine(totalLen, 0, totalLen, bendLength, 'OUTLINE');
        dxf += createLine(totalLen, bendLength, 0, bendLength, 'OUTLINE');
        dxf += createLine(0, bendLength, 0, 0, 'OUTLINE');

        var flatSegs = [];
        var bendGeom = geom.bends;
        for (var i = 0; i < dims.segments.length; i++) {
            var leftOSSB = 0, rightOSSB = 0;
            if (i < bendGeom.length) leftOSSB = bendGeom[i].OSSB;
            if (i > 0 && i - 1 < bendGeom.length) rightOSSB = bendGeom[i - 1].OSSB;
            var netLen = Math.max(0, dims.segments[i].length - leftOSSB - rightOSSB);
            flatSegs.push({ t: 's', w: netLen });
            if (i < bendGeom.length) flatSegs.push({ t: 'b', w: bendGeom[i].BA });
        }

        var xPos = 0;
        flatSegs.forEach(function (seg) {
            if (seg.t === 'b') {
                dxf += createLine(xPos, 0, xPos, bendLength, 'BEND_BOUNDARIES');
                dxf += createLine(xPos + seg.w / 2, 0, xPos + seg.w / 2, bendLength, 'BEND_CENTER');
                dxf += createLine(xPos + seg.w, 0, xPos + seg.w, bendLength, 'BEND_BOUNDARIES');
            }
            xPos += seg.w;
        });
        dxf += '0\nENDSEC\n0\nEOF\n';

        return dxf;
    }

    // Генерация DXF 2D-развёртки дерева граней (коробочка / кассета / лоток).
    // Смещаем координаты так, чтобы левый нижний угол габарита был в (0, 0).
    function buildTree(flatPattern) {
        if (!flatPattern) return null;
        var hasSegs = flatPattern.outlineSegments && flatPattern.outlineSegments.length > 0;
        var hasLoop = flatPattern.outlineLoops && flatPattern.outlineLoops.length > 0;
        if (!hasSegs && !hasLoop) return null;

        var ox = flatPattern.bbox.minX;
        var oy = flatPattern.bbox.minY;
        var dxf = dxfHeader();

        // 1. Единый замкнутый внешний контур для лазера (LINE + ARC)
        if (hasSegs) {
            for (var s = 0; s < flatPattern.outlineSegments.length; s++) {
                var seg = flatPattern.outlineSegments[s];
                if (seg.type === 'arc') {
                    dxf += createArc(seg.cx - ox, seg.cy - oy, seg.r, seg.startAngleDeg, seg.endAngleDeg, 'OUTLINE');
                } else {
                    dxf += createLine(seg.x1 - ox, seg.y1 - oy, seg.x2 - ox, seg.y2 - oy, 'OUTLINE');
                }
            }
        } else {
            var loop = flatPattern.outlineLoops[0];
            for (var i = 0; i < loop.length; i++) {
                var a = loop[i];
                var b = loop[(i + 1) % loop.length];
                dxf += createLine(a.x - ox, a.y - oy, b.x - ox, b.y - oy, 'OUTLINE');
            }
        }

        // 2. Линии гибов (осевая — красный штрих, границы BA — серый пунктир)
        for (var bi = 0; bi < flatPattern.bendZones.length; bi++) {
            var bz = flatPattern.bendZones[bi];
            dxf += createLine(bz.centerLine.x1 - ox, bz.centerLine.y1 - oy, bz.centerLine.x2 - ox, bz.centerLine.y2 - oy, 'BEND_CENTER');
            dxf += createLine(bz.bound1.x1 - ox, bz.bound1.y1 - oy, bz.bound1.x2 - ox, bz.bound1.y2 - oy, 'BEND_BOUNDARIES');
            dxf += createLine(bz.bound2.x1 - ox, bz.bound2.y1 - oy, bz.bound2.x2 - ox, bz.bound2.y2 - oy, 'BEND_BOUNDARIES');
        }

        dxf += '0\nENDSEC\n0\nEOF\n';
        return dxf;
    }

    KB.export = KB.export || {};
    KB.export.dxf = Object.freeze({
        createLine: createLine,
        createArc: createArc,
        createCircle: createCircle,
        build: build,
        buildTree: buildTree
    });
})(typeof window !== 'undefined' ? window : globalThis);
