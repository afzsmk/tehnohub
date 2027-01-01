/* 20-solver: 3D-матричная кинематика дерева граней, самопересечения и 2.5D-проверка коллизий по Z. Без DOM и Three.js. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var constants = KB.core.constants;
    var treeModel = KB.model.tree;
    var toolGeometry = KB.solver.tools;
    var kinematics2D = KB.solver.kinematics;
    var SIDES = constants.SIDES;

    // Соседние стороны для каждой стороны грани (в порядке: левый конец ребра, правый конец ребра)
    // Согласовано с локальной СК 3D: +X = право, +Z = bottom, -Z = top.
    var SIDE_ADJ = {
        top:    { left: 'left',   right: 'right'  },
        bottom: { left: 'right',  right: 'left'   },
        right:  { left: 'top',    right: 'bottom' },
        left:   { left: 'bottom', right: 'top'    }
    };

    // ===== Лёгкая 4x4 матричная математика (column-major, как в Three.js) =====
    function mat4Identity() {
        var m = new Float64Array(16);
        m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
        return m;
    }

    function mat4Multiply(a, b) {
        var out = new Float64Array(16);
        for (var col = 0; col < 4; col++) {
            var b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
            out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
            out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
            out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
            out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
        }
        return out;
    }

    function mat4Translation(tx, ty, tz) {
        var m = mat4Identity();
        m[12] = tx; m[13] = ty; m[14] = tz;
        return m;
    }

    function mat4RotX(rad) {
        var m = mat4Identity();
        var c = Math.cos(rad), s = Math.sin(rad);
        m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
        return m;
    }

    function mat4RotY(rad) {
        var m = mat4Identity();
        var c = Math.cos(rad), s = Math.sin(rad);
        m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
        return m;
    }

    function mat4RotZ(rad) {
        var m = mat4Identity();
        var c = Math.cos(rad), s = Math.sin(rad);
        m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
        return m;
    }

    function mat4InvertRigid(m) {
        var out = mat4Identity();
        out[0] = m[0]; out[1] = m[4]; out[2]  = m[8];
        out[4] = m[1]; out[5] = m[5]; out[6]  = m[9];
        out[8] = m[2]; out[9] = m[6]; out[10] = m[10];
        var tx = m[12], ty = m[13], tz = m[14];
        out[12] = -(out[0] * tx + out[4] * ty + out[8]  * tz);
        out[13] = -(out[1] * tx + out[5] * ty + out[9]  * tz);
        out[14] = -(out[2] * tx + out[6] * ty + out[10] * tz);
        return out;
    }

    function transformPt(m, x, y, z) {
        return {
            x: m[0] * x + m[4] * y + m[8]  * z + m[12],
            y: m[1] * x + m[5] * y + m[9]  * z + m[13],
            z: m[2] * x + m[6] * y + m[10] * z + m[14]
        };
    }

    function getBendGeom(geom, idx) {
        if (geom && geom.bends && geom.bends[idx]) return geom.bends[idx];
        return { bendAngleDeg: 90, loadBendDeg: 90, springbackDeg: 0, OSSB: 0, BA: 0, BD: 0 };
    }

    function getSideBendBranch(face, side, parentBranch) {
        if (side === 'bottom') return parentBranch || null;
        return (face.children && face.children[side]) ? face.children[side] : null;
    }

    function computeFaceLocalBounds(face, effW, geom, formedAngles, activeBendIndex, progress, parentBranch) {
        function sideOffset(side) {
            var br = getSideBendBranch(face, side, parentBranch);
            if (!br) return 0;
            var bg = getBendGeom(geom, br.bendIndex);
            var target = bg.bendAngleDeg;
            var cur = (br.bendIndex === activeBendIndex)
                ? target * progress
                : (formedAngles[br.bendIndex] || 0);
            var ratio = target > 0 ? Math.min(1, Math.max(0, cur / target)) : 0;
            return bg.OSSB - 0.5 * (1 - ratio) * (bg.BA || bg.OSSB * 2 || 0.1);
        }

        var offL = sideOffset('left');
        var offR = sideOffset('right');
        var offT = sideOffset('top');
        var offB = sideOffset('bottom');

        var x0 = -effW * 0.5 + offL;
        var x1 =  effW * 0.5 - offR;
        var z0 = -face.length * 0.5 + offT;
        var z1 =  face.length * 0.5 - offB;

        if (x1 < x0 + 0.2) { var mx = (x0 + x1) * 0.5; x0 = mx - 0.1; x1 = mx + 0.1; }
        if (z1 < z0 + 0.2) { var mz = (z0 + z1) * 0.5; z0 = mz - 0.1; z1 = mz + 0.1; }
        return { x0: x0, x1: x1, z0: z0, z1: z1 };
    }

    var SIDE_TO_RIGHT_YAW = {
        right:  0,
        top:    Math.PI * 0.5,
        left:   Math.PI,
        bottom: -Math.PI * 0.5
    };

    function computeTreeKinematics(tree, geom, formedAngles, activeBendIndex, progress, partTurned) {
        if (!tree || !tree.root || !geom) return null;

        var S = geom.S;
        var Ri = geom.R;
        var Rc = Ri + S * 0.5;
        var relief = treeModel.normalizeCornerRelief(tree.cornerRelief);
        var halfGap = (relief.gap || 0) * 0.5;

        var faceRecords = [];
        var bendRecords = [];
        var activeAnchorMatrix = null;
        var activeBendInfo = null;

        function walk(face, effW, worldMat, parentBranch, parentId, depth, ancestorBent) {
            var bounds = computeFaceLocalBounds(face, effW, geom, formedAngles, activeBendIndex, progress, parentBranch);

            faceRecords.push({
                id: face.id,
                parentId: parentId,
                parentBendIndex: parentBranch ? parentBranch.bendIndex : -1,
                isRaised: ancestorBent,
                label: face.label,
                depth: depth,
                bounds: bounds,
                worldMatrix: worldMat
            });

            for (var i = 0; i < SIDES.length; i++) {
                var side = SIDES[i];
                if (parentBranch && side === 'bottom') continue;
                var br = face.children && face.children[side];
                if (!br) continue;

                var bIdx = br.bendIndex;
                var bg = getBendGeom(geom, bIdx);
                var curDeg = (bIdx === activeBendIndex) ? (bg.bendAngleDeg * progress) : (formedAngles[bIdx] || 0);
                var curRad = curDeg * Math.PI / 180;
                var dir = br.direction >= 0 ? 1 : -1;

                // Вычисляем чистую ширину линии гиба и дочерней полки с учётом смежных угловых вырезов (OSSB + зазор/2),
                // чтобы дуги гиба не торчали за габарит углов коробочки и 3D-модель совпадала с 2D-развёрткой.
                var parentSpan = treeModel.getSideSpan(effW, face.length, side);
                var adj = SIDE_ADJ[side];
                var leftAdjBr = getSideBendBranch(face, adj.left, parentBranch);
                var rightAdjBr = getSideBendBranch(face, adj.right, parentBranch);
                var cornerTrimL = leftAdjBr ? (getBendGeom(geom, leftAdjBr.bendIndex).OSSB + halfGap) : 0;
                var cornerTrimR = rightAdjBr ? (getBendGeom(geom, rightAdjBr.bendIndex).OSSB + halfGap) : 0;

                var insetL = Math.max(Number(br.insetLeft) || 0, cornerTrimL);
                var insetR = Math.max(Number(br.insetRight) || 0, cornerTrimR);
                var u0 = -parentSpan * 0.5 + insetL;
                var u1 =  parentSpan * 0.5 - insetR;
                var childEffW = Math.max(4, u1 - u0);
                if (br.face && br.face.width !== null && br.face.width !== undefined) {
                    var reqW = Number(br.face.width);
                    if (Number.isFinite(reqW) && reqW > 0) childEffW = Math.max(4, Math.min(childEffW, reqW));
                }
                var edgeOffset = (u0 + u1) * 0.5 + (Number(br.face.offsetAlongEdge) || 0);

                var ex = 0, ez = 0;
                if (side === 'right')      { ex = bounds.x1; ez = edgeOffset; }
                else if (side === 'left')  { ex = bounds.x0; ez = -edgeOffset; }
                else if (side === 'top')   { ex = edgeOffset; ez = bounds.z0; }
                else                       { ex = -edgeOffset; ez = bounds.z1; }

                var edgeMat = mat4Multiply(worldMat, mat4Multiply(
                    mat4Translation(ex, 0, ez),
                    mat4RotY(SIDE_TO_RIGHT_YAW[side])
                ));

                var halfA = curRad * 0.5;
                var anchorLocal;
                if (curRad < 0.005) {
                    anchorLocal = mat4Translation(0, dir * S * 0.5, 0);
                } else {
                    var px = Ri * Math.sin(halfA);
                    var py = dir * (S * 0.5 + Ri * (1 - Math.cos(halfA)));
                    anchorLocal = mat4Multiply(mat4Translation(px, py, 0), mat4RotZ(dir * halfA));
                }
                var anchorMat = mat4Multiply(edgeMat, anchorLocal);
                if (dir < 0) {
                    anchorMat = mat4Multiply(anchorMat, mat4RotZ(Math.PI));
                }

                bendRecords.push({
                    bendIndex: bIdx,
                    bendId: br.bendId,
                    parentFaceId: face.id,
                    childFaceId: br.face.id,
                    side: side,
                    dir: dir,
                    curDeg: curDeg,
                    curRad: curRad,
                    edgeLength: childEffW,
                    edgeMatrix: edgeMat,
                    anchorMatrix: anchorMat,
                    label: br.face.label
                });

                if (bIdx === activeBendIndex) {
                    activeAnchorMatrix = anchorMat;
                    activeBendInfo = bendRecords[bendRecords.length - 1];
                }

                var afterBendLocal;
                if (curRad < 0.005) {
                    afterBendLocal = mat4Identity();
                } else {
                    var pivotY = dir * Rc;
                    afterBendLocal = mat4Multiply(
                        mat4Translation(0, pivotY, 0),
                        mat4Multiply(mat4RotZ(dir * curRad), mat4Translation(0, -pivotY, 0))
                    );
                }

                var childBoundsPreview = computeFaceLocalBounds(br.face, childEffW, geom, formedAngles, activeBendIndex, progress, br);
                var childLocalFromBend = mat4Multiply(
                    mat4RotY(-Math.PI * 0.5),
                    mat4Translation(0, 0, -childBoundsPreview.z1)
                );

                var childWorldMat = mat4Multiply(edgeMat, mat4Multiply(afterBendLocal, childLocalFromBend));
                var childRaised = ancestorBent || (bIdx !== activeBendIndex && curDeg > 5);
                walk(br.face, childEffW, childWorldMat, br, face.id, depth + 1, childRaised);
            }
        }

        walk(tree.root, tree.root.width, mat4Identity(), null, null, 0, false);

        var alignMat = mat4Identity();
        if (activeAnchorMatrix) {
            alignMat = mat4InvertRigid(activeAnchorMatrix);
            if (partTurned) {
                alignMat = mat4Multiply(mat4RotY(Math.PI), alignMat);
            }
        }

        var halfS = S * 0.5;
        var alignedFaces = faceRecords.map(function (fr) {
            var m = mat4Multiply(alignMat, fr.worldMatrix);
            var b = fr.bounds;
            var topQuad = [
                transformPt(m, b.x0,  halfS, b.z0),
                transformPt(m, b.x1,  halfS, b.z0),
                transformPt(m, b.x1,  halfS, b.z1),
                transformPt(m, b.x0,  halfS, b.z1)
            ];
            var botQuad = [
                transformPt(m, b.x0, -halfS, b.z0),
                transformPt(m, b.x1, -halfS, b.z0),
                transformPt(m, b.x1, -halfS, b.z1),
                transformPt(m, b.x0, -halfS, b.z1)
            ];
            var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
            var all8 = topQuad.concat(botQuad);
            for (var k = 0; k < 8; k++) {
                var p = all8[k];
                if (p.x < minX) minX = p.x;
                if (p.x > maxX) maxX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.y > maxY) maxY = p.y;
                if (p.z < minZ) minZ = p.z;
                if (p.z > maxZ) maxZ = p.z;
            }
            return {
                id: fr.id,
                parentId: fr.parentId,
                parentBendIndex: fr.parentBendIndex,
                isRaised: fr.isRaised,
                label: fr.label,
                depth: fr.depth,
                bounds: b,
                worldMatrix: m,
                topQuad: topQuad,
                botQuad: botQuad,
                aabb: { minX: minX, maxX: maxX, minY: minY, maxY: maxY, minZ: minZ, maxZ: maxZ }
            };
        });

        var clearanceWindow = computeClearanceWindow(alignedFaces, activeBendInfo, S);

        return {
            alignMatrix: alignMat,
            faces: alignedFaces,
            bends: bendRecords,
            activeBend: activeBendInfo,
            activeEdgeLength: activeBendInfo ? activeBendInfo.edgeLength : 0,
            clearanceWindow: clearanceWindow,
            progress: progress
        };
    }

    // ===== 3D-проверка самопересечения граней детали (металл в металл) =====
    function segmentIntersectsBox3D(p0, p1, minX, maxX, minY, maxY, minZ, maxZ) {
        var tMin = 0.0;
        var tMax = 1.0;

        var dx = p1.x - p0.x;
        if (Math.abs(dx) < 1e-9) {
            if (p0.x < minX || p0.x > maxX) return false;
        } else {
            var invX = 1.0 / dx;
            var tx1 = (minX - p0.x) * invX;
            var tx2 = (maxX - p0.x) * invX;
            if (tx1 > tx2) { var tmpX = tx1; tx1 = tx2; tx2 = tmpX; }
            if (tx1 > tMin) tMin = tx1;
            if (tx2 < tMax) tMax = tx2;
            if (tMin > tMax) return false;
        }

        var dy = p1.y - p0.y;
        if (Math.abs(dy) < 1e-9) {
            if (p0.y < minY || p0.y > maxY) return false;
        } else {
            var invY = 1.0 / dy;
            var ty1 = (minY - p0.y) * invY;
            var ty2 = (maxY - p0.y) * invY;
            if (ty1 > ty2) { var tmpY = ty1; ty1 = ty2; ty2 = tmpY; }
            if (ty1 > tMin) tMin = ty1;
            if (ty2 < tMax) tMax = ty2;
            if (tMin > tMax) return false;
        }

        var dz = p1.z - p0.z;
        if (Math.abs(dz) < 1e-9) {
            if (p0.z < minZ || p0.z > maxZ) return false;
        } else {
            var invZ = 1.0 / dz;
            var tz1 = (minZ - p0.z) * invZ;
            var tz2 = (maxZ - p0.z) * invZ;
            if (tz1 > tz2) { var tmpZ = tz1; tz1 = tz2; tz2 = tmpZ; }
            if (tz1 > tMin) tMin = tz1;
            if (tz2 < tMax) tMax = tz2;
            if (tMin > tMax) return false;
        }

        return tMax >= tMin;
    }

    function faceIntersectsOtherBox(faceA, faceB, invB, S) {
        var bA = faceA.bounds;
        var bB = faceB.bounds;
        var edgeTol = 0.45;
        var thickTol = Math.min(0.2, S * 0.15);

        var minX = bB.x0 + edgeTol, maxX = bB.x1 - edgeTol;
        var minZ = bB.z0 + edgeTol, maxZ = bB.z1 - edgeTol;
        var minY = -S * 0.5 + thickTol, maxY = S * 0.5 - thickTol;
        if (minX >= maxX || minZ >= maxZ || minY >= maxY) return false;

        var ax0 = bA.x0 + edgeTol, ax1 = bA.x1 - edgeTol;
        var az0 = bA.z0 + edgeTol, az1 = bA.z1 - edgeTol;
        if (ax0 >= ax1 || az0 >= az1) return false;

        var matAtoB = mat4Multiply(invB, faceA.worldMatrix);
        var frac = [0, 0.25, 0.5, 0.75, 1.0];
        var yLevels = [0, S * 0.5 - thickTol, -S * 0.5 + thickTol];

        for (var yi = 0; yi < yLevels.length; yi++) {
            var ly = yLevels[yi];
            for (var i = 0; i < frac.length; i++) {
                var lz = az0 + (az1 - az0) * frac[i];
                var p0 = transformPt(matAtoB, ax0, ly, lz);
                var p1 = transformPt(matAtoB, ax1, ly, lz);
                if (segmentIntersectsBox3D(p0, p1, minX, maxX, minY, maxY, minZ, maxZ)) return true;

                var lx = ax0 + (ax1 - ax0) * frac[i];
                var q0 = transformPt(matAtoB, lx, ly, az0);
                var q1 = transformPt(matAtoB, lx, ly, az1);
                if (segmentIntersectsBox3D(q0, q1, minX, maxX, minY, maxY, minZ, maxZ)) return true;
            }
        }
        return false;
    }

    function checkSelfCollisions3D(faces, S) {
        if (!faces || faces.length < 2) return { collides: false };
        var invMats = new Array(faces.length);

        for (var i = 0; i < faces.length; i++) {
            var fa = faces[i];
            for (var j = i + 1; j < faces.length; j++) {
                var fb = faces[j];
                // Не проверяем пару родитель–ребёнок (они соединены дугой гиба)
                if (fa.parentId === fb.id || fb.parentId === fa.id) continue;

                // Быстрый AABB-отсев
                var a = fa.aabb, b = fb.aabb;
                if (a.maxX < b.minX + 0.05 || b.maxX < a.minX + 0.05) continue;
                if (a.maxY < b.minY + 0.05 || b.maxY < a.minY + 0.05) continue;
                if (a.maxZ < b.minZ + 0.05 || b.maxZ < a.minZ + 0.05) continue;

                if (!invMats[j]) invMats[j] = mat4InvertRigid(fb.worldMatrix);
                if (faceIntersectsOtherBox(fa, fb, invMats[j], S)) {
                    return {
                        collides: true,
                        tool: 'self',
                        faceAId: fa.id,
                        faceBId: fb.id,
                        label: fa.label + ' ✕ ' + fb.label
                    };
                }
                if (!invMats[i]) invMats[i] = mat4InvertRigid(fa.worldMatrix);
                if (faceIntersectsOtherBox(fb, fa, invMats[i], S)) {
                    return {
                        collides: true,
                        tool: 'self',
                        faceAId: fa.id,
                        faceBId: fb.id,
                        label: fa.label + ' ✕ ' + fb.label
                    };
                }
            }
        }
        return { collides: false };
    }

    // Находит ближайшие уже согнутые и поднятые перпендикулярные стенки слева (-Z) и справа (+Z).
    function computeClearanceWindow(faces, activeBend, S) {
        var win = {
            zMin: -Infinity,
            zMax: Infinity,
            constrainedLeft: false,
            constrainedRight: false,
            needLeftHorn: false,
            needRightHorn: false
        };
        if (!activeBend) return win;

        var halfSpan = activeBend.edgeLength * 0.5;
        var activeParentId = activeBend.parentFaceId;
        var activeChildId = activeBend.childFaceId;

        for (var i = 0; i < faces.length; i++) {
            var f = faces[i];
            if (!f.isRaised) continue;
            if (f.id === activeParentId || f.id === activeChildId) continue;

            var bb = f.aabb;
            // Только стенки, реально возвышающиеся над матрицей в зоне пуансона
            if (bb.maxY <= 4.0) continue;
            if (bb.maxX < -65 || bb.minX > 16) continue;

            var zMid = (bb.minZ + bb.maxZ) * 0.5;
            if (zMid < 0) {
                if (bb.maxZ > win.zMin && bb.maxZ < halfSpan * 0.9) {
                    win.zMin = bb.maxZ;
                    win.constrainedLeft = true;
                    if (bb.minY > 12 && (bb.maxZ > -halfSpan + S * 2.5)) {
                        win.needLeftHorn = true;
                    }
                }
            } else {
                if (bb.minZ < win.zMax && bb.minZ > -halfSpan * 0.9) {
                    win.zMax = bb.minZ;
                    win.constrainedRight = true;
                    if (bb.minY > 12 && (bb.minZ < halfSpan - S * 2.5)) {
                        win.needRightHorn = true;
                    }
                }
            }
        }
        return win;
    }

    function clipPolyByZ(poly, zVal, keepGreater) {
        if (!poly || poly.length === 0) return [];
        var out = [];
        var n = poly.length;
        for (var i = 0; i < n; i++) {
            var a = poly[i];
            var b = poly[(i + 1) % n];
            var aIn = keepGreater ? (a.z >= zVal) : (a.z <= zVal);
            var bIn = keepGreater ? (b.z >= zVal) : (b.z <= zVal);
            if (aIn) out.push(a);
            if (aIn !== bIn) {
                var dz = b.z - a.z;
                var t = Math.abs(dz) > 1e-9 ? (zVal - a.z) / dz : 0;
                out.push({
                    x: a.x + (b.x - a.x) * t,
                    y: a.y + (b.y - a.y) * t,
                    z: zVal
                });
            }
        }
        return out;
    }

    function clipQuadToZRange(quad, zMin, zMax) {
        var p = clipPolyByZ(quad, zMin, true);
        if (p.length < 3) return [];
        return clipPolyByZ(p, zMax, false);
    }

    function distanceToPolygonBoundary(x, y, idx) {
        var b = idx.span > 0 ? Math.floor((y - idx.minY) * idx.inv) : 0;
        if (b < 0) b = 0;
        else if (b >= idx.binsCount) b = idx.binsCount - 1;
        var best = Infinity;
        var from = Math.max(0, b - 1);
        var to = Math.min(idx.binsCount - 1, b + 1);
        for (var k = from; k <= to; k++) {
            var list = idx.bins[k];
            for (var i = 0; i < list.length; i++) {
                var e = list[i];
                var dx = e.xi - e.xj, dy = e.yi - e.yj;
                var len2 = dx * dx + dy * dy;
                var t = len2 > 0 ? ((x - e.xj) * dx + (y - e.yj) * dy) / len2 : 0;
                if (t < 0) t = 0; else if (t > 1) t = 1;
                var d = Math.hypot(x - (e.xj + t * dx), y - (e.yj + t * dy));
                if (d < best) best = d;
            }
        }
        return best;
    }

    function samplePoly2D(poly) {
        var pts = [];
        var cx = 0, cy = 0;
        for (var i = 0; i < poly.length; i++) {
            var a = poly[i];
            var b = poly[(i + 1) % poly.length];
            pts.push(a);
            cx += a.x; cy += a.y;
            var edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
            var steps = Math.min(18, Math.max(1, Math.ceil(edgeLen / 5)));
            for (var s = 1; s < steps; s++) {
                var t = s / steps;
                pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
            }
        }
        pts.push({ x: cx / poly.length, y: cy / poly.length });
        return pts;
    }

    function testPolyPress(poly, S, dieBaseY, punchYOffset) {
        if (poly.length < 3) return null;
        var pts = samplePoly2D(poly);
        for (var p = 0; p < pts.length; p++) {
            var pt = pts[p];
            var px = pt.x;
            var py = pt.y - punchYOffset;
            if (py >= 144 && px >= -35 && px <= 35) return {tool:'ram',point:{x:pt.x,y:pt.y}};
            var dy = pt.y + S;
            if (dy <= dieBaseY && px >= -35 && px <= 35) return {tool:'bed',point:{x:pt.x,y:pt.y}};
        }
        return null;
    }

    function testPolyPunch(poly, isWorkZone, contactSafeDist, punchIdx, S, punchYOffset) {
        if (poly.length < 3) return null;
        var tol = Math.max(0.35, S * 0.3);
        var pts = samplePoly2D(poly);
        for (var p = 0; p < pts.length; p++) {
            var pt = pts[p];
            var px = pt.x;
            var py = pt.y - punchYOffset;
            var nearTip = isWorkZone && Math.hypot(px, py) <= contactSafeDist;
            if (!nearTip && kinematics2D.pointInPolygonIndexed(px, py, punchIdx)) {
                if (distanceToPolygonBoundary(px, py, punchIdx) > tol) return {tool:'punch',point:{x:pt.x,y:pt.y}};
            }
        }
        return null;
    }

    function testPolyDie(poly, isWorkZone, dieIdx, S, V) {
        if (poly.length < 3) return null;
        var halfV = V * 0.5;
        var tol = Math.max(0.35, S * 0.3);
        var pts = samplePoly2D(poly);
        for (var p = 0; p < pts.length; p++) {
            var pt = pts[p];
            var px = pt.x;
            var dy = pt.y + S;
            var inDieGroove = isWorkZone && (px >= -(halfV + 1.5) && px <= halfV + 1.5) && (dy >= -20 && dy <= 1.5);
            var restingOnDie = (dy >= -0.9 && dy <= 1.2 && px >= -30.5 && px <= 30.5);
            if (!inDieGroove && !restingOnDie && kinematics2D.pointInPolygonIndexed(px, dy, dieIdx)) {
                if (distanceToPolygonBoundary(px, dy, dieIdx) > tol) return {tool:'die',point:{x:pt.x,y:pt.y}};
            }
        }
        return null;
    }

    function checkTreeCollision3D(kinState, geom, punchPlan, punchType, isAcute, punchYOffset) {
        if (!kinState || !geom) return { collides: false };
        var S = geom.S;
        var V = geom.V;
        var Ri = geom.R;
        var offset = punchYOffset || 0;

        // 0. Проверка самопересечения граней детали (металл в металл)
        var selfHit = checkSelfCollisions3D(kinState.faces, S);
        if (selfHit.collides) return selfHit;

        var active = kinState.activeBend;
        if (!active) return { collides: false };

        var punchPoly = toolGeometry.getPunchPolygon(punchType || (isAcute ? 'acute' : 'gooseneck'));
        var punchIdx = kinematics2D.getPolygonIndexCache(punchPoly);
        var diePoly = toolGeometry.getDiePolygon(V, isAcute);
        var dieIdx = kinematics2D.getPolygonIndexCache(diePoly);
        var dieBaseY = (V <= 10 && !isAcute) ? -120 : -60;
        var contactSafeDist = Math.max(3.2, Ri + S * 0.25 + 1.2);

        if (kinState.progress === 0.0) {
            var minSupport = V * 0.5 + 3.0;
            var leftOk = false, rightOk = false;
            for (var s = 0; s < kinState.faces.length; s++) {
                var sf = kinState.faces[s];
                if (sf.id !== active.parentFaceId && sf.id !== active.childFaceId) continue;
                if (sf.aabb.minX <= -minSupport) leftOk = true;
                if (sf.aabb.maxX >=  minSupport) rightOk = true;
            }
            if (!leftOk || !rightOk) {
                return {
                    collides: true,
                    tool: 'die_support',leftOk,rightOk,
                    label: active.label + ' висит в воздухе (нет опоры на матрицу V' + V + ')'
                };
            }
        }

        // Реальный Z-диапазон наборного пуансона и секционной матрицы (по длине активного гиба)
        var halfEdge = active.edgeLength * 0.5;
        var zPunchMin = (punchPlan && punchPlan.ok) ? punchPlan.zStart : -halfEdge;
        var zPunchMax = (punchPlan && punchPlan.ok) ? punchPlan.zEnd   :  halfEdge;
        var zDieMin = -halfEdge + 0.5;
        var zDieMax =  halfEdge - 0.5;

        for (var i = 0; i < kinState.faces.length; i++) {
            var f = kinState.faces[i];
            var isWork = (f.id === active.parentFaceId || f.id === active.childFaceId);
            var quads = [f.topQuad, f.botQuad];

            for (var q = 0; q < 2; q++) {
                // 1. Верхняя балка и стол станка — сплошные по всей ширине Z
                var pressHit = testPolyPress(quads[q], S, dieBaseY, offset);
                if (pressHit) return { collides: true, ...pressHit, faceId:f.id, label: f.label };

                // 2. Сегментный пуансон — только в его Z-диапазоне [zPunchMin, zPunchMax]
                if (f.aabb.maxZ >= zPunchMin - 0.1 && f.aabb.minZ <= zPunchMax + 0.1) {
                    var clippedPunch = clipQuadToZRange(quads[q], zPunchMin, zPunchMax);
                    if (clippedPunch.length >= 3) {
                        var punchHit = testPolyPunch(clippedPunch, isWork, contactSafeDist, punchIdx, S, offset);
                        if (punchHit) return { collides: true, ...punchHit, faceId:f.id, label: f.label };
                    }
                }

                // 3. Матрица — в Z-диапазоне активного гиба [zDieMin, zDieMax]
                if (f.aabb.maxZ >= zDieMin - 0.1 && f.aabb.minZ <= zDieMax + 0.1) {
                    var clippedDie = clipQuadToZRange(quads[q], zDieMin, zDieMax);
                    if (clippedDie.length >= 3) {
                        var dieHit = testPolyDie(clippedDie, isWork || !f.isRaised, dieIdx, S, V);
                        if (dieHit) return { collides: true, ...dieHit, faceId:f.id, label: f.label };
                    }
                }
            }
        }

        return { collides: false };
    }

    KB.solver = KB.solver || {};
    KB.solver.kinematics3D = Object.freeze({
        mat4Identity: mat4Identity,
        mat4Multiply: mat4Multiply,
        mat4Translation: mat4Translation,
        mat4RotX: mat4RotX,
        mat4RotY: mat4RotY,
        mat4RotZ: mat4RotZ,
        mat4InvertRigid: mat4InvertRigid,
        transformPt: transformPt,
        computeTreeKinematics: computeTreeKinematics,
        checkSelfCollisions3D: checkSelfCollisions3D,
        checkTreeCollision3D: checkTreeCollision3D
    });
})(typeof window !== 'undefined' ? window : globalThis);
