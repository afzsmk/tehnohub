/* 30-three: 3D-развёртка прямо в сцене Three.js с реальными вырезами DXF, линиями гиба и размерами. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var THREE = global.THREE;

    function buildSheetMaterial(matKey) {
        var matProps = {
            steel:     { color: 0xa2bad3, roughness: 0.58, metalness: 0.22 },
            stainless: { color: 0xcfd5db, roughness: 0.25, metalness: 0.85 },
            aluminum:  { color: 0xe2e8f0, roughness: 0.35, metalness: 0.55 },
            copper:    { color: 0xcb6d51, roughness: 0.30, metalness: 0.75 }
        };
        var p = matProps[matKey] || matProps.steel;
        return new THREE.MeshStandardMaterial({
            color: p.color,
            roughness: p.roughness,
            metalness: p.metalness,
            side: THREE.DoubleSide
        });
    }

    // Создаёт чёткую плоскую 3D-плашку с текстом (CanvasTexture) в плоскости XZ,
    // которая не искажается как спрайт и идеально читается при виде сверху и под углом.
    function createFlatTextPlane(text, bgColor, textColor, worldHeight) {
        var canvas = document.createElement('canvas');
        var fontSize = 56;
        var padX = 28;
        var ctx = canvas.getContext('2d');
        ctx.font = '700 ' + fontSize + 'px Inter, Segoe UI, sans-serif';
        var tw = Math.ceil(ctx.measureText(text).width);
        canvas.width = Math.max(128, tw + padX * 2);
        canvas.height = 96;

        ctx.font = '700 ' + fontSize + 'px Inter, Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (bgColor) {
            var r = 18;
            var w = canvas.width, h = canvas.height;
            ctx.fillStyle = bgColor;
            ctx.beginPath();
            ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
            ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
            ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
            ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
            ctx.closePath();
            ctx.fill();
        }

        ctx.fillStyle = textColor || '#ffffff';
        ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.52);

        var tex = new THREE.CanvasTexture(canvas);
        tex.anisotropy = 4;
        var aspect = canvas.width / canvas.height;
        var geo = new THREE.PlaneGeometry(worldHeight * aspect, worldHeight);
        geo.rotateX(-Math.PI * 0.5);
        var mat = new THREE.MeshBasicMaterial({
            map: tex,
            toneMapped: false,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        var mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 20;
        return mesh;
    }

    function addLine3D(group, x1, y1, z1, x2, y2, z2, color, dashed, dashSize, gapSize) {
        var geo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x1, y1, z1),
            new THREE.Vector3(x2, y2, z2)
        ]);
        var mat;
        if (dashed) {
            mat = new THREE.LineDashedMaterial({
                color: color,
                dashSize: dashSize || 5,
                gapSize: gapSize || 2.5
            });
        } else {
            mat = new THREE.LineBasicMaterial({ color: color });
        }
        var line = new THREE.Line(geo, mat);
        if (dashed) line.computeLineDistances();
        line.renderOrder = 10;
        group.add(line);
        return line;
    }

    // Выносная размерная линия в плоскости XZ (горизонтальная вдоль X или вертикальная вдоль Z)
    function addDimensionXZ(group, p1, p2, offset, isHorizontal, labelText, yLevel, labelHeight) {
        var dimColor = 0x94a3b8;
        var tick = Math.min(4.5, Math.max(2.0, labelHeight * 0.35));
        if (isHorizontal) {
            var zDim = p1.z + offset;
            var dir = offset >= 0 ? 1 : -1;
            // Выносные линии
            addLine3D(group, p1.x, yLevel, p1.z + dir * 2, p1.x, yLevel, zDim + dir * 3, 0x475569, false);
            addLine3D(group, p2.x, yLevel, p2.z + dir * 2, p2.x, yLevel, zDim + dir * 3, 0x475569, false);
            // Основная размерная линия
            addLine3D(group, p1.x, yLevel, zDim, p2.x, yLevel, zDim, dimColor, false);
            // Засечки 45°
            addLine3D(group, p1.x - tick * 0.5, yLevel, zDim - tick * 0.5, p1.x + tick * 0.5, yLevel, zDim + tick * 0.5, dimColor, false);
            addLine3D(group, p2.x - tick * 0.5, yLevel, zDim - tick * 0.5, p2.x + tick * 0.5, yLevel, zDim + tick * 0.5, dimColor, false);
            var lbl = createFlatTextPlane(labelText, 'rgba(15, 23, 42, 0.86)', '#e2e8f0', labelHeight);
            lbl.position.set((p1.x + p2.x) * 0.5, yLevel + 0.15, zDim + dir * (labelHeight * 0.72));
            group.add(lbl);
        } else {
            var xDim = p1.x + offset;
            var dirX = offset >= 0 ? 1 : -1;
            addLine3D(group, p1.x + dirX * 2, yLevel, p1.z, xDim + dirX * 3, yLevel, p1.z, 0x475569, false);
            addLine3D(group, p2.x + dirX * 2, yLevel, p2.z, xDim + dirX * 3, yLevel, p2.z, 0x475569, false);
            addLine3D(group, xDim, yLevel, p1.z, xDim, yLevel, p2.z, dimColor, false);
            addLine3D(group, xDim - tick * 0.5, yLevel, p1.z - tick * 0.5, xDim + tick * 0.5, yLevel, p1.z + tick * 0.5, dimColor, false);
            addLine3D(group, xDim - tick * 0.5, yLevel, p2.z - tick * 0.5, xDim + tick * 0.5, yLevel, p2.z + tick * 0.5, dimColor, false);
            var lblV = createFlatTextPlane(labelText, 'rgba(15, 23, 42, 0.86)', '#e2e8f0', labelHeight);
            lblV.rotation.y = Math.PI * 0.5;
            lblV.position.set(xDim + dirX * (labelHeight * 0.78), yLevel + 0.15, (p1.z + p2.z) * 0.5);
            group.add(lblV);
        }
    }

    function buildShapeFromOutlineSegments(segments) {
        var shape = new THREE.Shape();
        if (!segments || segments.length === 0) return shape;
        shape.moveTo(segments[0].x1, segments[0].y1);
        for (var i = 0; i < segments.length; i++) {
            var seg = segments[i];
            if (seg.type === 'arc') {
                var aIn = Math.atan2(seg.y1 - seg.cy, seg.x1 - seg.cx);
                var aOut = Math.atan2(seg.y2 - seg.cy, seg.x2 - seg.cx);
                // Дуга разгрузки идёт по часовой стрелке (clockwise = true) от pIn к pOut
                shape.absarc(seg.cx, seg.cy, seg.r, aIn, aOut, true);
            } else {
                shape.lineTo(seg.x2, seg.y2);
            }
        }
        shape.closePath();
        return shape;
    }

    function getStepOrderMap(solverResult) {
        var map = {};
        if (solverResult && Array.isArray(solverResult.sequence)) {
            for (var i = 0; i < solverResult.sequence.length; i++) {
                var s = solverResult.sequence[i];
                var bIdx = (s.bendIdx !== undefined) ? s.bendIdx : s.bendIndex;
                map[bIdx] = i + 1;
            }
        }
        return map;
    }

    // 3D-развёртка для дерева граней (коробочка / кассета / лоток) с точными вырезами из DXF
    function buildTreeFlat3D(sheetGroup, flatPattern, geom, solverResult) {
        if (!sheetGroup || !flatPattern || !geom) return null;
        var segs = flatPattern.outlineSegments;
        if (!segs || segs.length < 3) return null;

        var S = geom.S;
        var bb = flatPattern.bbox;
        var cx = (bb.minX + bb.maxX) * 0.5;
        var cy = (bb.minY + bb.maxY) * 0.5;
        var maxSpan = Math.max(bb.width, bb.height, 60);
        var lblH = Math.max(6.5, Math.min(18, maxSpan * 0.045));
        var stepMap = getStepOrderMap(solverResult);

        var root = new THREE.Group();

        // 1. Тело листа, выдавленное из точного лазерного контура outlineSegments
        var shape = buildShapeFromOutlineSegments(segs);
        var extrudeGeo = new THREE.ExtrudeGeometry(shape, {
            depth: S,
            bevelEnabled: false,
            curveSegments: 16
        });
        // Поворот -90° вокруг X переводит 2D (x, y) в 3D XZ (x, z=-y), толщину z∈[0,S] в y∈[0,S]
        extrudeGeo.rotateX(-Math.PI * 0.5);
        extrudeGeo.translate(-cx, 0, cy);

        var sheetMat = buildSheetMaterial(geom.matKey);
        var sheetMesh = new THREE.Mesh(extrudeGeo, sheetMat);
        sheetMesh.castShadow = true;
        sheetMesh.receiveShadow = true;
        root.add(sheetMesh);

        // Чёткая обводка контура реза (вырезы разгрузки хорошо видны)
        var edgesGeo = new THREE.EdgesGeometry(extrudeGeo, 25);
        var edgesMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.72 });
        root.add(new THREE.LineSegments(edgesGeo, edgesMat));

        // 2. Зоны гибов, красные штриховые оси гибов и подписи (Г1 · 90° ↑ · #шаг)
        var yTop = S + 0.14;
        var zoneMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        for (var bi = 0; bi < flatPattern.bendZones.length; bi++) {
            var bz = flatPattern.bendZones[bi];

            // Оранжевая полоса зоны BA
            if (bz.polygon && bz.polygon.length === 4) {
                var zShape = new THREE.Shape();
                zShape.moveTo(bz.polygon[0].x - cx, bz.polygon[0].y - cy);
                for (var pi = 1; pi < 4; pi++) {
                    zShape.lineTo(bz.polygon[pi].x - cx, bz.polygon[pi].y - cy);
                }
                zShape.closePath();
                var zGeo = new THREE.ShapeGeometry(zShape);
                zGeo.rotateX(-Math.PI * 0.5);
                zGeo.translate(0, S + 0.06, 0);
                root.add(new THREE.Mesh(zGeo, zoneMat.clone()));
            }

            // Границы зоны гиба (серые)
            addLine3D(root, bz.bound1.x1 - cx, yTop, -(bz.bound1.y1 - cy), bz.bound1.x2 - cx, yTop, -(bz.bound1.y2 - cy), 0x94a3b8, false);
            addLine3D(root, bz.bound2.x1 - cx, yTop, -(bz.bound2.y1 - cy), bz.bound2.x2 - cx, yTop, -(bz.bound2.y2 - cy), 0x94a3b8, false);

            // Осевая линия гиба (красная штриховая — как в DXF!)
            var c1x = bz.centerLine.x1 - cx, c1z = -(bz.centerLine.y1 - cy);
            var c2x = bz.centerLine.x2 - cx, c2z = -(bz.centerLine.y2 - cy);
            addLine3D(root, c1x, yTop + 0.04, c1z, c2x, yTop + 0.04, c2z, 0xef4444, true, 5, 2.5);

            // Подпись на оси гиба: Г1 · 90° ↑ (#шаг)
            var dirSym = bz.direction > 0 ? '↑' : '↓';
            var stepTag = stepMap[bz.bendIndex] ? (' #' + stepMap[bz.bendIndex]) : '';
            var txt = 'Г' + (bz.bendIndex + 1) + ' ' + Math.round(bz.angle) + '° ' + dirSym + stepTag;
            var bgCol = bz.direction > 0 ? 'rgba(220, 38, 38, 0.90)' : 'rgba(37, 99, 235, 0.90)';
            var edgeLen = Math.hypot(c2x - c1x, c2z - c1z);
            var tagH = Math.min(lblH * 0.82, Math.max(4.5, edgeLen * 0.22));
            var tag = createFlatTextPlane(txt, bgCol, '#ffffff', tagH);
            tag.position.set((c1x + c2x) * 0.5, yTop + 0.25, (c1z + c2z) * 0.5);
            // Выравниваем подпись вдоль линии гиба, если линия вертикальная
            if (Math.abs(c2z - c1z) > Math.abs(c2x - c1x)) {
                tag.rotation.y = Math.PI * 0.5;
            }
            root.add(tag);
        }
        zoneMat.dispose();

        // 3. Габаритные размерные линии W × H
        var halfW = bb.width * 0.5;
        var halfH = bb.height * 0.5;
        var dimOffset = Math.max(14, maxSpan * 0.075);
        addDimensionXZ(root, { x: -halfW, z: halfH }, { x: halfW, z: halfH }, dimOffset, true, 'W = ' + bb.width.toFixed(2) + ' мм', S * 0.5, lblH);
        addDimensionXZ(root, { x: -halfW, z: -halfH }, { x: -halfW, z: halfH }, -dimOffset, false, 'H = ' + bb.height.toFixed(2) + ' мм', S * 0.5, lblH);

        sheetGroup.position.set(0, 0, 0);
        sheetGroup.rotation.set(0, 0, 0);
        sheetGroup.add(root);
        sheetGroup.updateMatrixWorld(true);
        return { width: bb.width, height: bb.height };
    }

    // 3D-развёртка для классического 1D-профиля (полоса totalLen × bendLength с линиями гиба и размерами полок)
    function buildProfileFlat3D(sheetGroup, geom, dims, totalLen, bendLength, solverResult) {
        if (!sheetGroup || !geom || !dims || !(totalLen > 0)) return null;
        var S = geom.S;
        var L = Math.max(10, Number(bendLength) || 100);
        var maxSpan = Math.max(totalLen, L, 60);
        var lblH = Math.max(6.0, Math.min(18, maxSpan * 0.045));
        var stepMap = getStepOrderMap(solverResult);

        var root = new THREE.Group();

        // 1. Лист заготовки в плоскости XZ: [-totalLen/2, +totalLen/2] × [-L/2, +L/2], y ∈ [0, S]
        var boxGeo = new THREE.BoxGeometry(totalLen, S, L);
        boxGeo.translate(0, S * 0.5, 0);
        var sheetMat = buildSheetMaterial(geom.matKey);
        var sheetMesh = new THREE.Mesh(boxGeo, sheetMat);
        sheetMesh.castShadow = true;
        sheetMesh.receiveShadow = true;
        root.add(sheetMesh);

        var edgesGeo = new THREE.EdgesGeometry(boxGeo);
        var edgesMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.72 });
        root.add(new THREE.LineSegments(edgesGeo, edgesMat));

        // 2. Сегменты, зоны BA, красные оси гибов и верхние размеры чистых полок
        var yTop = S + 0.14;
        var xCursor = -totalLen * 0.5;
        var dimOffset = Math.max(14, maxSpan * 0.075);
        var zoneMat = new THREE.MeshBasicMaterial({
            color: 0xf97316, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide
        });

        for (var i = 0; i < dims.segments.length; i++) {
            var leftOSSB = (i < geom.bends.length) ? geom.bends[i].OSSB : 0;
            var rightOSSB = (i > 0 && i - 1 < geom.bends.length) ? geom.bends[i - 1].OSSB : 0;
            var netLen = Math.max(0, dims.segments[i].length - leftOSSB - rightOSSB);

            if (netLen > 0.5) {
                var segMidX = xCursor + netLen * 0.5;
                var segLbl = createFlatTextPlane(netLen.toFixed(1), 'rgba(30, 41, 59, 0.82)', '#cbd5e1', Math.min(lblH * 0.75, Math.max(4.5, netLen * 0.28)));
                segLbl.position.set(segMidX, yTop + 0.2, -L * 0.5 - Math.max(8, lblH * 0.7));
                root.add(segLbl);
            }
            xCursor += netLen;

            if (i < geom.bends.length) {
                var ba = Math.max(0.1, geom.bends[i].BA);
                var zGeo = new THREE.PlaneGeometry(ba, L);
                zGeo.rotateX(-Math.PI * 0.5);
                zGeo.translate(xCursor + ba * 0.5, S + 0.06, 0);
                root.add(new THREE.Mesh(zGeo, zoneMat.clone()));

                addLine3D(root, xCursor, yTop, -L * 0.5, xCursor, yTop, L * 0.5, 0x94a3b8, false);
                addLine3D(root, xCursor + ba, yTop, -L * 0.5, xCursor + ba, yTop, L * 0.5, 0x94a3b8, false);
                addLine3D(root, xCursor + ba * 0.5, yTop + 0.04, -L * 0.5, xCursor + ba * 0.5, yTop + 0.04, L * 0.5, 0xef4444, true, 5, 2.5);

                var b = dims.bends[i];
                var dirSym = b.direction > 0 ? '↑' : '↓';
                var stepTag = stepMap[i] ? (' #' + stepMap[i]) : '';
                var txt = 'Г' + (i + 1) + ' ' + Math.round(b.angle) + '° ' + dirSym + stepTag;
                var bgCol = b.direction > 0 ? 'rgba(220, 38, 38, 0.90)' : 'rgba(37, 99, 235, 0.90)';
                var tag = createFlatTextPlane(txt, bgCol, '#ffffff', Math.min(lblH * 0.82, Math.max(4.5, L * 0.18)));
                tag.rotation.y = Math.PI * 0.5;
                tag.position.set(xCursor + ba * 0.5, yTop + 0.25, 0);
                root.add(tag);

                xCursor += ba;
            }
        }
        zoneMat.dispose();

        // 3. Габаритные размерные линии
        addDimensionXZ(root, { x: -totalLen * 0.5, z: L * 0.5 }, { x: totalLen * 0.5, z: L * 0.5 }, dimOffset, true, 'Lразв = ' + totalLen.toFixed(2) + ' мм', S * 0.5, lblH);
        addDimensionXZ(root, { x: -totalLen * 0.5, z: -L * 0.5 }, { x: -totalLen * 0.5, z: L * 0.5 }, -dimOffset, false, 'Lгиба = ' + L.toFixed(0) + ' мм', S * 0.5, lblH);

        sheetGroup.position.set(0, 0, 0);
        sheetGroup.rotation.set(0, 0, 0);
        sheetGroup.add(root);
        sheetGroup.updateMatrixWorld(true);
        return { width: totalLen, height: L };
    }

    KB.threeFlat = Object.freeze({
        buildTreeFlat3D: buildTreeFlat3D,
        buildProfileFlat3D: buildProfileFlat3D
    });
})(typeof window !== 'undefined' ? window : globalThis);
