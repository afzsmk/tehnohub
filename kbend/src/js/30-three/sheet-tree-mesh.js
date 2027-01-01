/* 30-three: 3D-сборка дерева граней коробочки и интерактивных маркеров свободных рёбер. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};
    var THREE = global.THREE;
    var constants = KB.core.constants;
    var treeModel = KB.model.tree;
    var kin3D = KB.solver.kinematics3D;
    var SIDES = constants.SIDES;

    function toThreeMatrix4(m) {
        var mat = new THREE.Matrix4();
        mat.fromArray(m);
        return mat;
    }

    function buildFaceMaterial(matKey) {
        var matProps = {
            steel:     { color: 0x839fbf, roughness: 0.54, metalness: 0.38 },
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

    function createBendArcGeometry(Ri, S, dir, bendAngleRad, edgeLength) {
        var bendShape = new THREE.Shape();
        if (dir > 0) {
            bendShape.absarc(0, Ri + S / 2, Ri + S, -Math.PI / 2, -Math.PI / 2 + bendAngleRad, false);
            bendShape.lineTo(Ri * Math.cos(-Math.PI / 2 + bendAngleRad), Ri + S / 2 + Ri * Math.sin(-Math.PI / 2 + bendAngleRad));
            bendShape.absarc(0, Ri + S / 2, Ri, -Math.PI / 2 + bendAngleRad, -Math.PI / 2, true);
        } else {
            bendShape.absarc(0, -Ri - S / 2, Ri + S, Math.PI / 2, Math.PI / 2 - bendAngleRad, true);
            bendShape.lineTo(Ri * Math.cos(Math.PI / 2 - bendAngleRad), -Ri - S / 2 + Ri * Math.sin(Math.PI / 2 - bendAngleRad));
            bendShape.absarc(0, -Ri - S / 2, Ri, Math.PI / 2 - bendAngleRad, Math.PI / 2, false);
        }
        var bendDeg = bendAngleRad * 180 / Math.PI;
        var geom = new THREE.ExtrudeGeometry(bendShape, {
            depth: edgeLength,
            bevelEnabled: false,
            curveSegments: Math.max(12, Math.ceil(bendDeg / 5))
        });
        geom.translate(0, 0, -edgeLength / 2);
        return geom;
    }

    // Строит 3D-геометрию дерева граней в переданной THREE.Group.
    function buildSheetTree(sheetGroup, tree, geom, customAnglesMap, alignBendIdx, turnPart, opts) {
        if (!sheetGroup || !tree || !tree.root || !geom) return null;
        var options = opts || {};
        var showLabels = !!options.showLabels;
        var selectedFaceId = options.selectedFaceId || 'root';
        var selectedBendIdx = (options.selectedBendIdx !== undefined) ? options.selectedBendIdx : -1;
        var createLabelFn = options.createTextSprite || null;

        var S = geom.S;
        var Ri = geom.R;
        var bendsList = treeModel.listBends(tree);
        var numBends = bendsList.length;

        var formedAngles = new Array(numBends);
        for (var i = 0; i < numBends; i++) {
            var targetDeg = geom.bends[i] ? geom.bends[i].bendAngleDeg : (180 - bendsList[i].angle);
            if (customAnglesMap && customAnglesMap[i] !== undefined) {
                formedAngles[i] = customAnglesMap[i];
            } else if (customAnglesMap) {
                formedAngles[i] = 0;
            } else {
                formedAngles[i] = targetDeg;
            }
        }

        // Расчёт опускания активного гиба в матрицу dPen (как в 1D)
        var dPen = 0.0;
        var activeProgress = 1.0;
        if (alignBendIdx >= 0 && alignBendIdx < numBends) {
            var targetA = geom.bends[alignBendIdx] ? geom.bends[alignBendIdx].bendAngleDeg : 90;
            var curA = formedAngles[alignBendIdx] || 0;
            activeProgress = targetA > 0 ? Math.min(1, Math.max(0, curA / targetA)) : 0;
            var V = geom.V || 16;
            dPen = (V / 2) * Math.sin((curA * Math.PI / 180) / 2) * 0.85;
        }

        var kin = kin3D.computeTreeKinematics(
            tree,
            geom,
            formedAngles,
            alignBendIdx >= 0 ? alignBendIdx : -1,
            activeProgress,
            !!turnPart
        );
        if (!kin) return null;

        var baseMat = buildFaceMaterial(geom.matKey);
        var selectedFaceMat = baseMat.clone();
        selectedFaceMat.color.set(0x3980ef); selectedFaceMat.emissive = new THREE.Color(0x184ed8);
        selectedFaceMat.emissiveIntensity = 0.22;

        var selectedBendMat = baseMat.clone();
        selectedBendMat.color.set(0x285bea); selectedBendMat.emissive = new THREE.Color(0x2545d1);
        selectedBendMat.emissiveIntensity = 0.35;

        var freeEdgeMat = new THREE.MeshStandardMaterial({
            color: 0x3365ff,
            emissive: 0x1334dc,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.72,
            roughness: 0.4
        });

        var rootContainer = new THREE.Group();
        sheetGroup.add(rootContainer);

        // 1. Создаём 3D-меши всех граней
        for (var fi = 0; fi < kin.faces.length; fi++) {
            var f = kin.faces[fi];
            var b = f.bounds;
            var w = Math.max(0.2, b.x1 - b.x0);
            var l = Math.max(0.2, b.z1 - b.z0);
            var cx = (b.x0 + b.x1) * 0.5;
            var cz = (b.z0 + b.z1) * 0.5;

            var faceGroup = new THREE.Group();
            faceGroup.matrixAutoUpdate = false;
            faceGroup.matrix.copy(toThreeMatrix4(f.worldMatrix));
            faceGroup.updateMatrixWorld(true);

            var isSelFace = (alignBendIdx < 0 && f.id === selectedFaceId);
            var boxGeo = new THREE.BoxGeometry(w, S, l);
            var mesh = new THREE.Mesh(boxGeo, isSelFace ? selectedFaceMat.clone() : baseMat.clone());
            mesh.position.set(cx, 0, cz);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData = {
                type: 'face',
                faceId: f.id,
                label: f.label
            };
            faceGroup.add(mesh);

            // Тонкая обводка рёбер грани для чёткой читаемости коробочки
            var edgesGeo = new THREE.EdgesGeometry(boxGeo);
            var edgesMat = new THREE.LineBasicMaterial({
                color: isSelFace ? 0x164df2 : 0x385574,
                transparent: true,
                opacity: isSelFace ? 0.9 : 0.48
            });
            var edgesLine = new THREE.LineSegments(edgesGeo, edgesMat);
            edgesLine.position.set(cx, 0, cz);
            faceGroup.add(edgesLine);

            // Интерактивные маркеры свободных рёбер у выбранной грани (клик -> добавить полку!)
            if (isSelFace && alignBendIdx < 0) {
                var freeSides = treeModel.getAvailableSides(tree, f.id);
                var markerThick = Math.max(1.6, S * 0.9);
                for (var fs = 0; fs < freeSides.length; fs++) {
                    var side = freeSides[fs];
                    var mw, ml, mx, mz;
                    if (side === 'top') {
                        mw = Math.max(4, w - 2); ml = markerThick; mx = cx; mz = b.z0 - markerThick * 0.55;
                    } else if (side === 'bottom') {
                        mw = Math.max(4, w - 2); ml = markerThick; mx = cx; mz = b.z1 + markerThick * 0.55;
                    } else if (side === 'right') {
                        mw = markerThick; ml = Math.max(4, l - 2); mx = b.x1 + markerThick * 0.55; mz = cz;
                    } else {
                        mw = markerThick; ml = Math.max(4, l - 2); mx = b.x0 - markerThick * 0.55; mz = cz;
                    }
                    var mGeo = new THREE.BoxGeometry(mw, S * 1.15, ml);
                    var mMesh = new THREE.Mesh(mGeo, freeEdgeMat.clone());
                    mMesh.position.set(mx, 0, mz);
                    mMesh.userData = {
                        type: 'freeEdge',
                        faceId: f.id,
                        side: side,
                        label: 'Добавить полку (' + side + ')'
                    };
                    faceGroup.add(mMesh);
                }
            }

            if (showLabels && alignBendIdx < 0 && createLabelFn) {
                var fLbl = createLabelFn(f.label, 'rgba(59, 130, 246, 0.9)');
                if (fLbl) {
                    fLbl.position.set(cx, S * 0.5 + 7, cz);
                    fLbl.userData = { type: 'label', targetType: 'face', faceId: f.id, baseScale: { x: 18, y: 4.5 } };
                    faceGroup.add(fLbl);
                }
            }

            rootContainer.add(faceGroup);
        }

        // 2. Создаём 3D-дуги всех гибов
        var alignMat = kin.alignMatrix;
        for (var bi = 0; bi < kin.bends.length; bi++) {
            var bend = kin.bends[bi];
            if (bend.curRad < 0.005) continue;

            var bendWorldMat = kin3D.mat4Multiply(alignMat, bend.edgeMatrix);
            var bendGroup = new THREE.Group();
            bendGroup.matrixAutoUpdate = false;
            bendGroup.matrix.copy(toThreeMatrix4(bendWorldMat));
            bendGroup.updateMatrixWorld(true);

            var arcGeo = createBendArcGeometry(Ri, S, bend.dir, bend.curRad, Math.max(1, bend.edgeLength));
            var isSelBend = (bend.bendIndex === selectedBendIdx || bend.bendIndex === alignBendIdx);
            var arcMesh = new THREE.Mesh(arcGeo, isSelBend ? selectedBendMat.clone() : baseMat.clone());
            arcMesh.castShadow = true;
            arcMesh.receiveShadow = true;
            arcMesh.userData = {
                type: 'bendArc',
                bendIdx: bend.bendIndex,
                bendId: bend.bendId,
                label: 'Г' + (bend.bendIndex + 1) + ' · ' + bend.label
            };
            bendGroup.add(arcMesh);

            if (showLabels && alignBendIdx < 0 && createLabelFn) {
                var bLbl = createLabelFn('Г' + (bend.bendIndex + 1), 'rgba(245, 158, 11, 0.92)');
                if (bLbl) {
                    bLbl.position.set(0, bend.dir * (Ri + S + 6), 0);
                    bLbl.userData = { type: 'label', targetType: 'bend', bendIdx: bend.bendIndex, baseScale: { x: 14, y: 3.8 } };
                    bendGroup.add(bLbl);
                }
            }

            rootContainer.add(bendGroup);
        }

        // 3. Финальное позиционирование контейнера
        sheetGroup.position.set(0, 0, 0);
        sheetGroup.rotation.set(0, 0, 0);
        sheetGroup.updateMatrixWorld(true);

        if (alignBendIdx >= 0) {
            sheetGroup.position.y = -dPen;
            sheetGroup.updateMatrixWorld(true);
        } else {
            var bbox = new THREE.Box3().setFromObject(sheetGroup);
            var center = new THREE.Vector3();
            bbox.getCenter(center);
            sheetGroup.position.x -= center.x;
            sheetGroup.position.y -= bbox.min.y;
            sheetGroup.position.z -= center.z;
            sheetGroup.updateMatrixWorld(true);
        }

        baseMat.dispose();
        selectedFaceMat.dispose();
        selectedBendMat.dispose();
        freeEdgeMat.dispose();

        return {
            dPen: dPen,
            kin: kin
        };
    }

    KB.threeTree = Object.freeze({
        buildSheetTree: buildSheetTree
    });
})(typeof window !== 'undefined' ? window : globalThis);
