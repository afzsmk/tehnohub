/* 40-ui: плоская SVG-развёртка (1D-профиль + 2D-дерево коробочки), масштаб и панорамирование. */
(function (KB) {
    "use strict";

    var S = KB.state;
    var svg = document.getElementById('flatSvg');
    var drawingArea = document.getElementById('drawingArea');
    var scale = 1;
    var offsetX = 0;
    var offsetY = 0;
    var isPanning = false;
    var panStart = { x: 0, y: 0 };
    var panOffsetStart = { x: 0, y: 0 };
    var getBendLength = function () { return 100; };
    var onSelectBend = function () {};

    function applyTransform() {
        var g = document.getElementById('mainGroup');
        if (g) g.setAttribute('transform', 'translate(' + offsetX + ',' + offsetY + ') scale(' + scale + ')');
        document.querySelectorAll('.dim-text').forEach(function (t) {
            t.style.fontSize = (13 / scale) + 'px';
        });
        document.querySelectorAll('.bend-zone-text').forEach(function (t) {
            t.style.fontSize = (10 / scale) + 'px';
        });
    }

    function fit() {
        var g = document.getElementById('mainGroup');
        if (!g) return;
        try {
            var bbox = g.getBBox();
            if (!bbox || bbox.width === 0 || bbox.height === 0) {
                scale = 1;
                offsetX = 0;
                offsetY = 0;
            } else {
                var pad = 0.78;
                var W = 800;
                var H = 300;
                scale = Math.min((W * pad) / bbox.width, (H * pad) / bbox.height, 2.5);
                offsetX = (W - bbox.width * scale) / 2 - bbox.x * scale;
                offsetY = (H - bbox.height * scale) / 2 - bbox.y * scale;
            }
        } catch (e) {
            scale = 1;
            offsetX = 0;
            offsetY = 0;
        }
        applyTransform();
    }

    function createSvgEl(tag, attrs) {
        var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        if (attrs) {
            Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
        }
        return el;
    }

    function buildOutlinePathD(segments, mapPt, drawScale) {
        if (!segments || segments.length === 0) return '';
        var p0 = mapPt({ x: segments[0].x1, y: segments[0].y1 });
        var parts = ['M ' + p0.x.toFixed(2) + ' ' + p0.y.toFixed(2)];
        for (var i = 0; i < segments.length; i++) {
            var seg = segments[i];
            var pEnd = mapPt({ x: seg.x2, y: seg.y2 });
            if (seg.type === 'arc') {
                var rSvg = (seg.r * drawScale).toFixed(2);
                parts.push('A ' + rSvg + ' ' + rSvg + ' 0 ' + (seg.largeArc ? 1 : 0) + ' 1 ' + pEnd.x.toFixed(2) + ' ' + pEnd.y.toFixed(2));
            } else {
                parts.push('L ' + pEnd.x.toFixed(2) + ' ' + pEnd.y.toFixed(2));
            }
        }
        parts.push('Z');
        return parts.join(' ');
    }

    function drawTree(flatPattern) {
        KB.three.hideCanvas();
        svg.style.display = 'block';
        KB.three.stop();

        document.getElementById('collisionBadge').classList.remove('show', 'withdrawal');
        document.getElementById('punchHint').classList.remove('show');

        svg.innerHTML = '';
        var g = createSvgEl('g', { id: 'mainGroup' });
        svg.appendChild(g);

        if (!flatPattern || !flatPattern.outlineLoops || flatPattern.outlineLoops.length === 0) {
            var emptyT = createSvgEl('text', { x: '400', y: '150', 'text-anchor': 'middle', fill: '#8899aa' });
            emptyT.textContent = 'Нет данных развёртки';
            g.appendChild(emptyT);
            return;
        }

        var bb = flatPattern.bbox;
        var spanX = Math.max(1, bb.width);
        var spanY = Math.max(1, bb.height);
        var drawScale = Math.min(580 / spanX, 210 / spanY, 1.8);
        var cxWorld = (bb.minX + bb.maxX) * 0.5;
        var cyWorld = (bb.minY + bb.maxY) * 0.5;

        function mapPt(pt) {
            return {
                x: 400 + (pt.x - cxWorld) * drawScale,
                y: 150 - (pt.y - cyWorld) * drawScale
            };
        }

        // 1. Единый замкнутый внешний контур (включая врезанные дуги разгрузки углов)
        if (flatPattern.outlineSegments && flatPattern.outlineSegments.length > 0) {
            var dStr = buildOutlinePathD(flatPattern.outlineSegments, mapPt, drawScale);
            g.appendChild(createSvgEl('path', { d: dStr, class: 'flat-body' }));
        } else {
            var loop = flatPattern.outlineLoops[0];
            var ptsStr = loop.map(function (p) {
                var mp = mapPt(p);
                return mp.x.toFixed(2) + ',' + mp.y.toFixed(2);
            }).join(' ');
            g.appendChild(createSvgEl('polygon', { points: ptsStr, class: 'flat-body' }));
        }

        // 2. Зоны гибов и осевые линии гибов
        flatPattern.bendZones.forEach(function (bz) {
            var zPts = bz.polygon.map(function (p) {
                var mp = mapPt(p);
                return mp.x.toFixed(2) + ',' + mp.y.toFixed(2);
            }).join(' ');
            var zonePoly = createSvgEl('polygon', {
                points: zPts,
                class: 'bend-zone',
                'data-bend-idx': bz.bendIndex
            });
            zonePoly.addEventListener('click', function () { onSelectBend(bz.bendIndex); });
            g.appendChild(zonePoly);

            var c1 = mapPt({ x: bz.centerLine.x1, y: bz.centerLine.y1 });
            var c2 = mapPt({ x: bz.centerLine.x2, y: bz.centerLine.y2 });
            g.appendChild(createSvgEl('line', {
                x1: c1.x.toFixed(2), y1: c1.y.toFixed(2),
                x2: c2.x.toFixed(2), y2: c2.y.toFixed(2),
                class: 'bend-line'
            }));

            var mx = (c1.x + c2.x) * 0.5;
            var my = (c1.y + c2.y) * 0.5;
            var lbl = createSvgEl('text', {
                x: mx.toFixed(2),
                y: my.toFixed(2),
                class: 'bend-zone-text'
            });
            lbl.textContent = 'Г' + (bz.bendIndex + 1) + (bz.direction > 0 ? ' ↑' : ' ↓');
            g.appendChild(lbl);
        });

        // 3. Габаритные размерные линии W × H
        var pBL = mapPt({ x: bb.minX, y: bb.minY });
        var pTR = mapPt({ x: bb.maxX, y: bb.maxY });

        var yDim = pBL.y + 18;
        g.appendChild(createSvgEl('line', { x1: pBL.x, y1: yDim, x2: pTR.x, y2: yDim, class: 'dim-line' }));
        var txtW = createSvgEl('text', { x: (pBL.x + pTR.x) * 0.5, y: yDim + 15, 'text-anchor': 'middle', class: 'dim-text' });
        txtW.textContent = 'W = ' + bb.width.toFixed(2) + ' мм';
        g.appendChild(txtW);

        var xDim = pBL.x - 18;
        g.appendChild(createSvgEl('line', { x1: xDim, y1: pTR.y, x2: xDim, y2: pBL.y, class: 'dim-line' }));
        var txtH = createSvgEl('text', {
            x: xDim - 8, y: (pTR.y + pBL.y) * 0.5,
            'text-anchor': 'end', 'dominant-baseline': 'central', class: 'dim-text'
        });
        txtH.textContent = 'H = ' + bb.height.toFixed(2) + ' мм';
        g.appendChild(txtH);
    }

    function draw(geom, dims, totalLen) {
        KB.three.hideCanvas();
        svg.style.display = 'block';
        KB.three.stop();

        document.getElementById('collisionBadge').classList.remove('show', 'withdrawal');
        document.getElementById('punchHint').classList.remove('show');

        svg.innerHTML = '';
        var g = createSvgEl('g', { id: 'mainGroup' });
        svg.appendChild(g);
        if (!geom || totalLen <= 0) {
            var t = createSvgEl('text', { x: '400', y: '150', 'text-anchor': 'middle', fill: '#8899aa' });
            t.textContent = 'Введите параметры';
            g.appendChild(t);
            return;
        }

        var L_mm = getBendLength();
        var drawScale = Math.min(600 / totalLen, 1.5);
        var drawLen = totalLen * drawScale;
        var stripH = L_mm * drawScale;
        var startX = (800 - drawLen) / 2;
        var baseY = 150 + stripH / 2;

        g.appendChild(createSvgEl('rect', {
            x: startX, y: baseY - stripH, width: drawLen, height: stripH, class: 'flat-body'
        }));

        function addDim(x1, x2, y, label, above) {
            if (above === undefined) above = true;
            var ly = above ? y - stripH - 16 : y + 16;
            var dg = createSvgEl('g');
            dg.appendChild(createSvgEl('line', { x1: x1, x2: x2, y1: ly, y2: ly, class: 'dim-line' }));
            dg.appendChild(createSvgEl('polygon', { points: x1 + ',' + ly + ' ' + (x1 + 5) + ',' + (ly - 3) + ' ' + (x1 + 5) + ',' + (ly + 3), fill: '#64748b' }));
            dg.appendChild(createSvgEl('polygon', { points: x2 + ',' + ly + ' ' + (x2 - 5) + ',' + (ly - 3) + ' ' + (x2 - 5) + ',' + (ly + 3), fill: '#64748b' }));
            var txt = createSvgEl('text', { x: (x1 + x2) / 2, y: above ? ly - 7 : ly + 15, 'text-anchor': 'middle', class: 'dim-text' });
            txt.textContent = label;
            dg.appendChild(txt);
            g.appendChild(dg);
        }

        function addVerticalDim(x, y1, y2, label, left) {
            if (left === undefined) left = true;
            var lx = left ? x - 20 : x + 20;
            var dg = createSvgEl('g');
            dg.appendChild(createSvgEl('line', { x1: lx, x2: lx, y1: y1, y2: y2, class: 'dim-line' }));
            dg.appendChild(createSvgEl('polygon', { points: lx + ',' + y1 + ' ' + (lx - 3) + ',' + (y1 + 5) + ' ' + (lx + 3) + ',' + (y1 + 5), fill: '#64748b' }));
            dg.appendChild(createSvgEl('polygon', { points: lx + ',' + y2 + ' ' + (lx - 3) + ',' + (y2 - 5) + ' ' + (lx + 3) + ',' + (y2 - 5), fill: '#64748b' }));
            var txt = createSvgEl('text', {
                x: left ? lx - 8 : lx + 8, y: (y1 + y2) / 2,
                'text-anchor': left ? 'end' : 'start', 'dominant-baseline': 'central', class: 'dim-text'
            });
            txt.textContent = label;
            dg.appendChild(txt);
            g.appendChild(dg);
        }

        function drawBendZone(xStart, w, baVal, bendIdx) {
            var zone = createSvgEl('rect', {
                x: xStart, y: baseY - stripH, width: w, height: stripH,
                class: 'bend-zone', 'data-bend-idx': bendIdx
            });
            zone.addEventListener('click', function () { onSelectBend(bendIdx); });
            g.appendChild(zone);

            [xStart, xStart + w].forEach(function (x) {
                g.appendChild(createSvgEl('line', { x1: x, x2: x, y1: baseY - stripH, y2: baseY, class: 'bend-line' }));
            });

            var txt = createSvgEl('text', { x: xStart + w / 2, y: baseY - stripH / 2, class: 'bend-zone-text' });
            txt.textContent = 'BA ' + baVal.toFixed(1);
            g.appendChild(txt);
        }

        var flatSegs = [];
        var bendGeom = geom.bends;
        for (var i = 0; i < dims.segments.length; i++) {
            var segLenVal = dims.segments[i].length;
            var leftOSSB = 0;
            var rightOSSB = 0;
            if (i < bendGeom.length) leftOSSB = bendGeom[i].OSSB;
            if (i > 0 && i - 1 < bendGeom.length) rightOSSB = bendGeom[i - 1].OSSB;
            var netLen = segLenVal - leftOSSB - rightOSSB;

            flatSegs.push({ t: 's', w: Math.max(0, netLen) * drawScale, lbl: netLen.toFixed(1) });
            if (i < S.bends.length) {
                flatSegs.push({ t: 'b', w: bendGeom[i].BA * drawScale, ba: bendGeom[i].BA, idx: i });
            }
        }

        var xPos = startX;
        flatSegs.forEach(function (seg) {
            if (seg.t === 'b') drawBendZone(xPos, seg.w, seg.ba, seg.idx);
            else if (seg.w > 0.1) addDim(xPos, xPos + seg.w, baseY, seg.lbl, true);
            xPos += seg.w;
        });
        addDim(startX, startX + drawLen, baseY, totalLen.toFixed(2) + ' мм', false);
        addVerticalDim(startX, baseY - stripH, baseY, 'L = ' + L_mm + ' мм', true);
    }

    function init(options) {
        options = options || {};
        if (options.getBendLength) getBendLength = options.getBendLength;
        if (options.onSelectBend) onSelectBend = options.onSelectBend;

        svg.addEventListener('wheel', function (e) {
            if (S.currentView !== 'flat') return;
            e.preventDefault();
            var rect = drawingArea.getBoundingClientRect();
            var mx = e.clientX - rect.left;
            var my = e.clientY - rect.top;
            var factor = e.deltaY < 0 ? 1.1 : 0.9;
            var nextScale = Math.min(3, Math.max(0.4, scale * factor));
            offsetX = mx - (mx - offsetX) * (nextScale / scale);
            offsetY = my - (my - offsetY) * (nextScale / scale);
            scale = nextScale;
            applyTransform();
        });

        drawingArea.addEventListener('mousedown', function (e) {
            if (S.currentView !== 'flat') return;
            if (e.button === 0) {
                isPanning = true;
                panStart = { x: e.clientX, y: e.clientY };
                panOffsetStart = { x: offsetX, y: offsetY };
                e.preventDefault();
            }
        });

        window.addEventListener('mousemove', function (e) {
            if (!isPanning) return;
            offsetX = panOffsetStart.x + (e.clientX - panStart.x);
            offsetY = panOffsetStart.y + (e.clientY - panStart.y);
            applyTransform();
        });

        window.addEventListener('mouseup', function () {
            isPanning = false;
        });
    }

    KB.ui = KB.ui || {};
    KB.ui.flatView = Object.freeze({
        init: init,
        draw: draw,
        drawTree: drawTree,
        fit: fit,
        applyTransform: applyTransform
    });
})(window.KB = window.KB || {});
