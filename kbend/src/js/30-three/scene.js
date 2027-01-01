/* 30-three: 3D-сцена, лист, оснастка, камера и проверка коллизий.
   Состояние приложения — KB.state; колбэки редактора — через context. */
(function (KB) {
    "use strict";

    var THREE = window.THREE;
    var ST = KB.state;
    var C = null;

    var scene = null, camera = null, renderer = null, controls = null, sheetGroup = null;
    var punchMesh = null, dieMesh = null, segmentedPunchGroup = null, lastTreeKin = null;
    var currentPunchLength = 0, currentPunchKey = '';
    var currentDieLength = 0, currentDieKey = '';
    var gridHelper = null, floorMesh = null;
    var renderLoopRunning = false;
    var animId = null;

    const collisionMaterial = new THREE.MeshStandardMaterial({
        color: 0xff2222,
        transparent: true,
        opacity: 0.75,
        emissive: 0xff0000,
        emissiveIntensity: 0.3,
        side: THREE.DoubleSide
    });

    function createTextSprite(text, bgColor) {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 512; canvas.height = 128;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = bgColor;
            ctx.beginPath();
            const r = 64;
            ctx.moveTo(r, 0);
            ctx.lineTo(512-r, 0);
            ctx.quadraticCurveTo(512, 0, 512, r);
            ctx.lineTo(512, 128-r);
            ctx.quadraticCurveTo(512, 128, 512-r, 128);
            ctx.lineTo(r, 128);
            ctx.quadraticCurveTo(0, 128, 0, 128-r);
            ctx.lineTo(0, r);
            ctx.quadraticCurveTo(0, 0, r, 0);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 64px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, 256, 68);

            const texture = new THREE.CanvasTexture(canvas);
            const spriteMaterial = new THREE.SpriteMaterial({ map: texture, depthTest: false });
            const sprite = new THREE.Sprite(spriteMaterial);

            sprite.scale.set(18, 4.5, 1);
            sprite.userData = { type: 'label', baseScale: { x: 18, y: 4.5 } };
            sprite.renderOrder = 999;
            return sprite;
        } catch(e) {
            return null;
        }
    }

    const _spriteWorldPos = new THREE.Vector3();
    function updateSpriteScales() {
        if (!sheetGroup || !camera) return;
        const baseDist = 180;
        sheetGroup.traverse(child => {
            if (child.isSprite && child.userData && child.userData.baseScale) {
                child.getWorldPosition(_spriteWorldPos);
                const dist = camera.position.distanceTo(_spriteWorldPos);
                const factor = Math.max(0.15, dist / baseDist);
                const bs = child.userData.baseScale;
                child.scale.set(bs.x * factor, bs.y * factor, 1);
            }
        });
    }

    // Рекурсивная очистка Three.js объектов для предотвращения утечек памяти
    function disposeGroup(group) {
        while (group.children.length > 0) {
            const child = group.children[0];
            if (child === punchMesh || child === dieMesh) {
                group.remove(child);
                continue;
            }
            if (child.name === 'upperRamMesh' || child.name === 'lowerBedMesh') {
                group.remove(child);
                continue;
            }
            if (child.children && child.children.length > 0) disposeGroup(child);
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (child.material === collisionMaterial) { /* не диспоузим общий материал */ }
                else {
                    if (child.material.map) child.material.map.dispose();
                    child.material.dispose();
                }
            }
            group.remove(child);
        }
    }

    // ==========================================
    //  ОСНАСТКА DURMA AD-R 40175
    // ==========================================

    const PUNCH_GOOSENECK_Y_OFFSET = 1.18402631 - 0.8;

    function createGooseneckPunchShape() {
        const shape = new THREE.Shape();
        const yo = PUNCH_GOOSENECK_Y_OFFSET;

        shape.moveTo(0.589911, 0.643651 - yo);
        shape.lineTo(4.069089, 4.440124 - yo);
        shape.lineTo(-32.224911, 62.522124 - yo);
        const cx = -15.26378619;
        const cy = 73.12024823 - yo;
        const r = 20;
        const startAngle = Math.atan2(62.52212353 - yo - cy, -32.22491093 - cx);
        const endAngle = Math.atan2(92.14112353 - yo - cy, -21.44491093 - cx);
        shape.absarc(cx, cy, r, startAngle, endAngle, true);
        shape.lineTo(7.00008907, 101.38412353 - yo);
        shape.lineTo(7.00008907, 114.38412353 - yo);
        shape.lineTo(6.00008907, 115.38412353 - yo);
        shape.lineTo(-6.99991093, 115.38412353 - yo);
        shape.lineTo(-6.99991093, 144.38412353 - yo);
        shape.lineTo(-7.99991093, 145.38412353 - yo);
        shape.lineTo(-18.99991093, 145.38412353 - yo);
        shape.lineTo(-19.99991093, 144.38412353 - yo);
        shape.lineTo(-19.99991093, 115.184124 - yo);
        shape.lineTo(-49.999911, 115.184124 - yo);
        shape.lineTo(-59.999911, 105.184124 - yo);
        shape.lineTo(-59.999911, 66.588124 - yo);
        shape.lineTo(-4.985911, 6.550124 - yo);
        shape.lineTo(-4.985911, 5.440124 - yo);
        shape.lineTo(-0.589911, 0.643651 - yo);
        const noseCx = 0.0;
        const noseCy = 0.8;
        const noseR = 0.8;
        const noseStartAngle = Math.atan2(0.643651 - yo - noseCy, -0.589911 - noseCx);
        const noseEndAngle = Math.atan2(0.643651 - yo - noseCy, 0.589911 - noseCx);
        shape.absarc(noseCx, noseCy, noseR, noseStartAngle, noseEndAngle, false);

        return shape;
    }

    function createAcutePunchShape() {
        const shape = new THREE.Shape();
        const r = 0.8;
        const halfAngle = (13 * Math.PI) / 180;
        const tanHalf = Math.tan(halfAngle);
        const noseCy = r;

        const xTangent = r * Math.sin(halfAngle);
        const yTangent = noseCy - r * Math.cos(halfAngle);

        const xRight = 7.0;
        const yRight = yTangent + (xRight - xTangent) / tanHalf;

        shape.moveTo(xTangent, yTangent);
        shape.lineTo(xRight, yRight);
        shape.lineTo(xRight, 117);
        shape.lineTo(xRight, 147);
        shape.lineTo(-20, 147);
        shape.lineTo(-20, 142);
        shape.lineTo(-16, 142);
        shape.lineTo(-16, 134);
        shape.lineTo(-20, 134);
        shape.lineTo(-20, 130);
        shape.lineTo(-7, 117);
        shape.lineTo(-7, yRight);
        shape.lineTo(-xTangent, yTangent);
        shape.absarc(0, noseCy, r, -Math.PI / 2 - halfAngle, -Math.PI / 2 + halfAngle, false);
        shape.closePath();

        return shape;
    }

    function getPunchPolygon(type) {
        return KB.solver.tools.getPunchPolygon(type);
    }

    function getDieShoulderRadius(V, dieAngleDeg) {
        if (dieAngleDeg <= 65) {
            if (V <= 10) return 1.5;
            if (V <= 16) return 2.0;
            if (V <= 22) return 2.5;
            return 3.0;
        } else {
            if (V <= 10) return 2.75;
            if (V <= 22) return 2.0;
            return 3.0;
        }
    }

    function createDieV10Shape() {
        const shape = new THREE.Shape();
        const V = 10.0;
        const halfV = V / 2;
        const halfAngle = (42.5 * Math.PI) / 180;
        const vDepth = halfV / Math.tan(halfAngle);
        const R = 2.75;
        const dTop = R * Math.tan((Math.PI / 2 - halfAngle) / 2);
        const xcLeft = -halfV - dTop;
        const xcRight = halfV + dTop;

        shape.moveTo(-9, 0);
        shape.lineTo(xcLeft, 0);
        shape.absarc(xcLeft, -R, R, Math.PI / 2, halfAngle, true);
        shape.lineTo(0, -vDepth);
        shape.lineTo(xcRight - R * Math.cos(halfAngle), -R + R * Math.sin(halfAngle));
        shape.absarc(xcRight, -R, R, Math.PI - halfAngle, Math.PI / 2, true);
        shape.lineTo(9, 0);
        shape.lineTo(9, -102);
        shape.lineTo(30, -102);
        shape.lineTo(30, -120);
        shape.lineTo(-30, -120);
        shape.lineTo(-30, -102);
        shape.lineTo(-9, -102);
        shape.lineTo(-9, 0);
        shape.closePath();
        return shape;
    }

    function create4WayDieShape(dieAngleDeg, vTop, vBottom, vLeft, vRight) {
        const shape = new THREE.Shape();
        const halfAngle = (dieAngleDeg / 2 * Math.PI) / 180;
        const tanA = Math.tan(halfAngle);

        const halfVtop = vTop / 2;
        const depthTop = halfVtop / tanA;
        const R = getDieShoulderRadius(vTop, dieAngleDeg);
        const dTop = R * Math.tan((Math.PI / 2 - halfAngle) / 2);
        const xcLeft = -halfVtop - dTop;
        const xcRight = halfVtop + dTop;

        shape.moveTo(-30, 0);
        shape.lineTo(xcLeft, 0);
        shape.absarc(xcLeft, -R, R, Math.PI / 2, halfAngle, true);
        shape.lineTo(0, -depthTop);
        shape.lineTo(xcRight - R * Math.cos(halfAngle), -R + R * Math.sin(halfAngle));
        shape.absarc(xcRight, -R, R, Math.PI - halfAngle, Math.PI / 2, true);
        shape.lineTo(30, 0);

        const halfVright = vRight / 2;
        const depthRight = halfVright / tanA;
        shape.lineTo(30, -30 + halfVright);
        shape.lineTo(30 - depthRight, -30);
        shape.lineTo(30, -30 - halfVright);
        shape.lineTo(30, -60);

        const halfVbottom = vBottom / 2;
        const depthBottom = halfVbottom / tanA;
        shape.lineTo(halfVbottom, -60);
        shape.lineTo(0, -60 + depthBottom);
        shape.lineTo(-halfVbottom, -60);
        shape.lineTo(-30, -60);

        const halfVleft = vLeft / 2;
        const depthLeft = halfVleft / tanA;
        shape.lineTo(-30, -30 - halfVleft);
        shape.lineTo(-30 + depthLeft, -30);
        shape.lineTo(-30, -30 + halfVleft);
        shape.closePath();

        return shape;
    }

    function getDieShape(V, isAcute) {
        if (isAcute) {
            if (V === 10) return create4WayDieShape(60, 10, 35, 16, 22);
            if (V === 16) return create4WayDieShape(60, 16, 22, 10, 35);
            if (V === 22) return create4WayDieShape(60, 22, 16, 35, 10);
            return create4WayDieShape(60, 35, 10, 22, 16);
        } else {
            if (V <= 10) return createDieV10Shape();
            if (V === 16) return create4WayDieShape(85, 16, 35, 22, 50);
            if (V === 22) return create4WayDieShape(85, 22, 50, 16, 35);
            if (V === 35) return create4WayDieShape(85, 35, 50, 22, 16);
            return create4WayDieShape(85, 50, 35, 16, 22);
        }
    }

    function getDiePolygon(V, isAcute) {
        return KB.solver.tools.getDiePolygon(V, isAcute);
    }

    function getPunchMesh(length, punchType) {
        const key = `${punchType}_${length}`;
        if (punchMesh && currentPunchKey !== key) {
            punchMesh.geometry.dispose();
        }

        if (!punchMesh || currentPunchKey !== key) {
            const shape = (punchType === 'acute') ? createAcutePunchShape() : createGooseneckPunchShape();
            const extrudeSettings = { depth: length, bevelEnabled: false };
            const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
            geometry.translate(0, 0, -length / 2);

            const material = new THREE.MeshStandardMaterial({
                color: 0x4f627a,
                metalness: 0.7,
                roughness: 0.3,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.78
            });

            if (!punchMesh) {
                punchMesh = new THREE.Mesh(geometry, material);
            } else {
                punchMesh.geometry = geometry;
            }

            const oldRam = punchMesh.getObjectByName('upperRamMesh');
            if (oldRam) {
                if (oldRam.geometry) oldRam.geometry.dispose();
                punchMesh.remove(oldRam);
            }
            const ramWidth = 70;
            const ramHeight = 160;
            const ramDepth = length + 40;
            const ramGeom = new THREE.BoxGeometry(ramWidth, ramHeight, ramDepth);
            ramGeom.translate(0, 145 + ramHeight / 2, 0);
            const ramMat = new THREE.MeshStandardMaterial({
                color: 0x1e293b,
                metalness: 0.8,
                roughness: 0.3,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85
            });
            const ramMesh = new THREE.Mesh(ramGeom, ramMat);
            ramMesh.name = 'upperRamMesh';
            punchMesh.add(ramMesh);

            currentPunchKey = key;
            currentPunchLength = length;
        } else {
            if (!punchMesh.getObjectByName('upperRamMesh')) {
                const ramWidth = 70;
                const ramHeight = 160;
                const ramDepth = length + 40;
                const ramGeom = new THREE.BoxGeometry(ramWidth, ramHeight, ramDepth);
                ramGeom.translate(0, 145 + ramHeight / 2, 0);
                const ramMat = new THREE.MeshStandardMaterial({
                    color: 0x1e293b,
                    metalness: 0.8,
                    roughness: 0.3,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: 0.85
                });
                const ramMesh = new THREE.Mesh(ramGeom, ramMat);
                ramMesh.name = 'upperRamMesh';
                punchMesh.add(ramMesh);
            }
        }
        return punchMesh;
    }

    function getDieMesh(length, V, isAcute) {
        const key = `die_${isAcute ? 60 : 85}_V${V}_${length}`;
        if (dieMesh && currentDieKey !== key) {
            dieMesh.geometry.dispose();
        }

        if (!dieMesh || currentDieKey !== key || currentDieLength !== length) {
            const shape = getDieShape(V, isAcute);
            const extrudeSettings = { depth: length, bevelEnabled: false };
            const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
            geometry.translate(0, 0, -length / 2);

            const material = new THREE.MeshStandardMaterial({
                color: 0x2c3b4d,
                metalness: 0.6,
                roughness: 0.45,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.85
            });

            if (!dieMesh) {
                dieMesh = new THREE.Mesh(geometry, material);
            } else {
                dieMesh.geometry = geometry;
            }

            const oldBed = dieMesh.getObjectByName('lowerBedMesh');
            if (oldBed) {
                if (oldBed.geometry) oldBed.geometry.dispose();
                dieMesh.remove(oldBed);
            }
            const dieBaseY = (V <= 10 && !isAcute) ? -120 : -60;
            const bedWidth = 70;
            const bedHeight = 150;
            const bedDepth = length + 60;
            const bedGeom = new THREE.BoxGeometry(bedWidth, bedHeight, bedDepth);
            bedGeom.translate(0, dieBaseY - bedHeight / 2, 0);
            const bedMat = new THREE.MeshStandardMaterial({
                color: 0x0f172a,
                metalness: 0.6,
                roughness: 0.5,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.88
            });
            const bedMesh = new THREE.Mesh(bedGeom, bedMat);
            bedMesh.name = 'lowerBedMesh';
            dieMesh.add(bedMesh);

            currentDieKey = key;
            currentDieLength = length;
        } else {
            if (!dieMesh.getObjectByName('lowerBedMesh')) {
                const dieBaseY = (V <= 10 && !isAcute) ? -120 : -60;
                const bedWidth = 70;
                const bedHeight = 150;
                const bedDepth = length + 60;
                const bedGeom = new THREE.BoxGeometry(bedWidth, bedHeight, bedDepth);
                bedGeom.translate(0, dieBaseY - bedHeight / 2, 0);
                const bedMat = new THREE.MeshStandardMaterial({
                    color: 0x0f172a,
                    metalness: 0.6,
                    roughness: 0.5,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: 0.88
                });
                const bedMesh = new THREE.Mesh(bedGeom, bedMat);
                bedMesh.name = 'lowerBedMesh';
                dieMesh.add(bedMesh);
            }
        }
        return dieMesh;
    }

    function updatePunchAndDie(activeBendOverride, punchYOffset = 0, forcePartTurned = null) {
        const punchHint = document.getElementById('punchHint');
        const punchFlipBtn = document.getElementById('viewPunchFlipBtn');

        const showTools = ST.punchEnabled || (ST.simCurrentStep >= 0);

        // Автоматически скрываем сетку и пол при отображении инструмента/симуляции, чтобы они не перекрывали матрицу и деталь
        if (gridHelper) gridHelper.visible = !showTools;
        if (floorMesh) floorMesh.visible = !showTools;

        if (segmentedPunchGroup && segmentedPunchGroup.parent) {
            segmentedPunchGroup.parent.remove(segmentedPunchGroup);
        }
        if (!showTools) {
            if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
            if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
            if (punchHint) punchHint.classList.remove('show');
            if (punchFlipBtn) punchFlipBtn.style.display = 'none';
            return;
        }

        if (punchFlipBtn) {
            punchFlipBtn.style.display = 'flex';
            punchFlipBtn.disabled = ST.simCurrentStep >= 0;
            punchFlipBtn.title = ST.simCurrentStep >= 0
                ? 'Ориентация детали для этого шага выбрана технологическим решателем'
                : 'Повернуть деталь на 180° вокруг вертикальной оси (F)';
            punchFlipBtn.classList.toggle('active', (forcePartTurned !== null ? forcePartTurned : ST.partTurned));
        }

        let bIdx = (activeBendOverride !== undefined) ? activeBendOverride : ST.selectedBendIdx;

        if (bIdx < 0 || bIdx >= ST.bends.length) {
            if (ST.bends.length > 0) {
                bIdx = 0;
                ST.selectedBendIdx = 0;
                C.updateBendEditor();
            } else {
                if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
                if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
                if (punchHint) punchHint.classList.add('show');
                return;
            }
        }

        if (punchHint) punchHint.classList.remove('show');

        const L = C.getBendLength();
        const bendAngle = ST.bends[bIdx] ? ST.bends[bIdx].angle : 90;
        const isAcute = bendAngle < 85;
        let punchType = (ST.manualPunch && ST.manualPunch !== 'auto') ? ST.manualPunch : (isAcute ? 'acute' : 'gooseneck');
        if (ST.manualPunch === 'auto') {
            if (ST.simCurrentStep >= 0 && ST.simSolverResult && ST.simSolverResult.sequence && ST.simSolverResult.sequence[ST.simCurrentStep]) {
                if (ST.simSolverResult.sequence[ST.simCurrentStep].punchType) {
                    punchType = ST.simSolverResult.sequence[ST.simCurrentStep].punchType;
                }
            } else if (ST.simSolverResult && ST.simSolverResult.sequence && ST.simSolverResult.sequence.length > 0) {
                const stepItem = ST.simSolverResult.sequence.find(s => s.bendIdx === bIdx);
                if (stepItem && stepItem.punchType) punchType = stepItem.punchType;
            }
        }
        const V = C.getDieV();
        const S = C.getThickness();

        const pMesh = getPunchMesh(L, punchType);
        const dMesh = getDieMesh(L, V, punchType==="acute");

        scene.add(pMesh);
        scene.add(dMesh);

        const dPen = ST.currentDPen || 0.0;

        // Оснастка всегда остаётся в одной ориентации. Поворачивается заготовка.
        pMesh.position.set(0, punchYOffset - dPen, 0);
        pMesh.rotation.set(0, 0, 0);

        dMesh.position.set(0, -S, 0);
        dMesh.rotation.set(0, 0, 0);
    }

    function updatePunch() {
        updatePunchAndDie();
    }

    function pointInPolygon(x, y, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const xi = poly[i].x, yi = poly[i].y;
            const xj = poly[j].x, yj = poly[j].y;
            const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    function checkSegmentsIntersect(p1, p2, p3, p4) {
        function ccw(a, b, c) {
            return (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
        }
        return (ccw(p1, p3, p4) !== ccw(p2, p3, p4)) && (ccw(p1, p2, p3) !== ccw(p1, p2, p4));
    }

    function checkSegmentBoxIntersect(p1, p2, xmin, xmax, ymin, ymax) {
        if (p1.x >= xmin && p1.x <= xmax && p1.y >= ymin && p1.y <= ymax) return true;
        if (p2.x >= xmin && p2.x <= xmax && p2.y >= ymin && p2.y <= ymax) return true;
        const tl = { x: xmin, y: ymax }, tr = { x: xmax, y: ymax };
        const bl = { x: xmin, y: ymin }, br = { x: xmax, y: ymin };
        if (checkSegmentsIntersect(p1, p2, tl, tr)) return true;
        if (checkSegmentsIntersect(p1, p2, tr, br)) return true;
        if (checkSegmentsIntersect(p1, p2, br, bl)) return true;
        if (checkSegmentsIntersect(p1, p2, bl, tl)) return true;
        return false;
    }

    function checkPunchCollision() {
        ST.hasCollision = false;
        const isWithdrawalPhase = ST.simCurrentStep >= 0 && ST.simPhaseType === 'withdraw';
        collisionMaterial.color.setHex(0xff2222);
        collisionMaterial.emissive.setHex(0xff0000);
        if (ST.simObservedCollisionStep !== ST.simCurrentStep) {
            ST.simObservedCollisionStep = ST.simCurrentStep;
            ST.simObservedHardCollision = '';
        }

        // Сначала синхронизируем статус с решателем; текущая коллизия
        // на рабочем положении уточнит его ниже.
        const statusDot = document.getElementById('simDot');
        const statusTextEl = document.getElementById('simStatusText');
        if (statusDot && statusTextEl && ST.simSolverResult) {
            if (ST.simCurrentStep >= 0 && ST.simObservedHardCollision) {
                statusDot.className = 'status-dot status-error';
                statusTextEl.textContent = ST.simObservedHardCollision;
            } else {
                statusDot.className = 'status-dot ' + (ST.simSolverResult.isFeasible ? 'status-ok' : 'status-error');
                statusTextEl.textContent = ST.simSolverResult.message;
            }
        }
        const badge = document.getElementById('collisionBadge');
        const punchBtn = document.getElementById('viewPunchBtn');

        if (sheetGroup) {
            sheetGroup.traverse(child => {
                if (child.isMesh && child.userData && child.userData._origMaterial) {
                    child.material = child.userData._origMaterial;
                }
            });
        }

        const showTools = ST.punchEnabled || (ST.simCurrentStep >= 0);
        if (!showTools || !punchMesh || !punchMesh.parent || !sheetGroup) {
            if (sheetGroup && KB.solver && KB.solver.kinematics && typeof KB.solver.kinematics.checkProfileSelfCollision2D === 'function') {
                const geomCheck = C.calculateGeometry();
                const dimsCheck = { segments: ST.segments, bends: ST.bends };
                if (geomCheck && dimsCheck.bends.length >= 2) {
                    const allDegs = geomCheck.bends.map(b => b.bendAngleDeg);
                    const selfRes = KB.solver.kinematics.checkProfileSelfCollision2D(geomCheck, dimsCheck, allDegs);
                    if (selfRes && selfRes.collides) {
                        ST.hasCollision = true;
                        sheetGroup.traverse(child => {
                            if (child.isMesh && child.userData && child.userData.type === 'segment' &&
                                (child.userData.segIdx === selfRes.segA || child.userData.segIdx === selfRes.segB)) {
                                if (!child.userData._origMaterial) child.userData._origMaterial = child.material;
                                child.material = collisionMaterial;
                            }
                        });
                        if (badge) {
                            const text = document.getElementById('collisionText');
                            if (text) text.textContent = 'Самопересечение полок: ' + selfRes.label;
                            badge.classList.remove('withdrawal');
                            badge.classList.add('show');
                        }
                        if (punchBtn) punchBtn.classList.add('collision');
                        return true;
                    }
                }
            }
            if (badge) badge.classList.remove('show', 'withdrawal');
            if (punchBtn) punchBtn.classList.remove('collision');
            return false;
        }

        const L = C.getBendLength();
        const curBIdx = (ST.simCurrentStep >= 0 && ST.simSequence[ST.simCurrentStep])
            ? ST.simSequence[ST.simCurrentStep].bendIdx
            : (ST.selectedBendIdx >= 0 ? ST.selectedBendIdx : 0);
        const bendAngle = (curBIdx >= 0 && ST.bends[curBIdx]) ? ST.bends[curBIdx].angle : 90;
        const isAcute = bendAngle < 85;
        let punchType = (ST.manualPunch && ST.manualPunch !== 'auto') ? ST.manualPunch : (isAcute ? 'acute' : 'gooseneck');
        if (ST.manualPunch === 'auto') {
            if (ST.simCurrentStep >= 0 && ST.simSolverResult && ST.simSolverResult.sequence && ST.simSolverResult.sequence[ST.simCurrentStep]) {
                if (ST.simSolverResult.sequence[ST.simCurrentStep].punchType) {
                    punchType = ST.simSolverResult.sequence[ST.simCurrentStep].punchType;
                }
            } else if (ST.simSolverResult && ST.simSolverResult.sequence && ST.simSolverResult.sequence.length > 0) {
                const stepItem = ST.simSolverResult.sequence.find(s => s.bendIdx === curBIdx);
                if (stepItem && stepItem.punchType) punchType = stepItem.punchType;
            }
        }
        const punchPoly = getPunchPolygon(punchType);
        const V = C.getDieV();
        const hasDie = dieMesh && dieMesh.parent;
        const diePoly = hasDie ? getDiePolygon(V, punchType==='acute') : null;

        const collisions = [];
        const collidingLabels = new Set();
        let hasPunchColl = false;
        let hasDieColl = false;
        let hasRamColl = false;
        let hasBedColl = false;

        const geom = C.calculateGeometry();
        const Ri = geom ? geom.R : 2.0;
        const S = geom ? geom.S : 2.0;
        const contactSafeDist = Math.max(2.8, Ri + S * 0.2 + 0.8);
        const halfV = V / 2;
        const dieBaseY = (V <= 10 && punchType!=='acute') ? -120 : -60;

        sheetGroup.traverse(child => {
            if (!child.isMesh) return;
            if (child === punchMesh || child === dieMesh) return;
            if (!child.userData || !child.userData.type) return;

            const uType = child.userData.type;
            if (uType !== 'segment' && uType !== 'bendArc' && uType !== 'bendFlat') return;

            child.updateMatrixWorld(true);
            punchMesh.updateMatrixWorld(true);
            if (hasDie) dieMesh.updateMatrixWorld(true);

            const isCurrentBend = (uType === 'bendArc' || uType === 'bendFlat') && (child.userData.bendIdx === curBIdx);
            const isAdjacentSeg = (uType === 'segment') && (child.userData.segIdx === curBIdx || child.userData.segIdx === curBIdx + 1);
            const isWorkZone = isCurrentBend || isAdjacentSeg;

            let meshCollided = false;
            const testPoints = [];
            const outlineCorners = [];

            if (uType === 'segment' || uType === 'bendFlat') {
                const netLen = child.userData.netLen || child.geometry.parameters.width;
                const segS = child.userData.S || S;
                if (!netLen || netLen <= 0) return;

                const steps = Math.max(3, Math.ceil(netLen / 2));
                for (let k = 0; k <= steps; k++) {
                    const lx = -netLen / 2 + (k / steps) * netLen;
                    testPoints.push(new THREE.Vector3(lx, segS / 2, 0));
                    testPoints.push(new THREE.Vector3(lx, -segS / 2, 0));
                    if (segS >= 1.5) {
                        testPoints.push(new THREE.Vector3(lx, 0, 0));
                    }
                }

                outlineCorners.push(new THREE.Vector3(-netLen / 2, -segS / 2, 0));
                outlineCorners.push(new THREE.Vector3( netLen / 2, -segS / 2, 0));
                outlineCorners.push(new THREE.Vector3( netLen / 2,  segS / 2, 0));
                outlineCorners.push(new THREE.Vector3(-netLen / 2,  segS / 2, 0));
            } else if (uType === 'bendArc') {
                if (isCurrentBend) return;

                const bDir = child.userData.dir;
                const bRi = child.userData.Ri;
                const bS = child.userData.S;
                const bAngle = child.userData.bendAngleRad;
                if (!bAngle || bAngle <= 0) return;

                const aSteps = Math.max(4, Math.ceil((bAngle * 180 / Math.PI) / 10));
                const cY = bDir * (bRi + bS / 2);
                const startA = bDir > 0 ? -Math.PI / 2 : Math.PI / 2;
                const endA = bDir > 0 ? -Math.PI / 2 + bAngle : Math.PI / 2 - bAngle;

                for (let k = 0; k <= aSteps; k++) {
                    const phi = startA + (k / aSteps) * (endA - startA);
                    const cosPhi = Math.cos(phi);
                    const sinPhi = Math.sin(phi);

                    testPoints.push(new THREE.Vector3(bRi * cosPhi, cY + bRi * sinPhi, 0));
                    testPoints.push(new THREE.Vector3((bRi + bS) * cosPhi, cY + (bRi + bS) * sinPhi, 0));
                    if (bS >= 1.5) {
                        testPoints.push(new THREE.Vector3((bRi + bS / 2) * cosPhi, cY + (bRi + bS / 2) * sinPhi, 0));
                    }
                }
            }

            for (let pt of testPoints) {
                const worldP = child.localToWorld(pt.clone());

                const localPunchP = punchMesh.worldToLocal(worldP.clone());
                if (Math.abs(localPunchP.z) <= L / 2 + 0.5) {
                    if (localPunchP.y >= 144 && Math.abs(localPunchP.x) <= 35) {
                        meshCollided = true;
                        hasRamColl = true;
                        break;
                    }

                    const distTip = Math.hypot(localPunchP.x, localPunchP.y);
                    if (!isWorkZone || distTip > contactSafeDist) {
                        if (pointInPolygon(localPunchP.x, localPunchP.y, punchPoly)) {
                            meshCollided = true;
                            hasPunchColl = true;
                            break;
                        }
                    }
                }

                if (!meshCollided && hasDie && diePoly) {
                    const localDieP = dieMesh.worldToLocal(worldP.clone());
                    if (Math.abs(localDieP.z) <= L / 2 + 0.5) {
                        if (localDieP.y <= dieBaseY && Math.abs(localDieP.x) <= 35) {
                            meshCollided = true;
                            hasBedColl = true;
                            break;
                        }

                        const inDieGrooveZone = isWorkZone && (Math.abs(localDieP.x) <= halfV + 1.5) && (localDieP.y >= -20 && localDieP.y <= 1.5);
                        const isRestingOnDieTop = (localDieP.y >= -0.8 && localDieP.y <= 1.0 && Math.abs(localDieP.x) <= 30.5);
                        if (!inDieGrooveZone && !isRestingOnDieTop) {
                            if (pointInPolygon(localDieP.x, localDieP.y, diePoly)) {
                                meshCollided = true;
                                hasDieColl = true;
                                break;
                            }
                        }
                    }
                }
            }

            if (!meshCollided && outlineCorners.length === 4) {
                const localCorners = outlineCorners.map(c => {
                    const wp = child.localToWorld(c.clone());
                    return punchMesh.worldToLocal(wp);
                });

                for (let ci = 0; ci < 4; ci++) {
                    const ca = localCorners[ci];
                    const cb = localCorners[(ci + 1) % 4];

                    if (Math.abs(ca.z) > L / 2 + 0.5 && Math.abs(cb.z) > L / 2 + 0.5) continue;

                    if ((ca.y >= 144 || cb.y >= 144) && checkSegmentBoxIntersect(ca, cb, -35, 35, 144, 400)) {
                        meshCollided = true;
                        hasRamColl = true;
                        break;
                    }

                    if (hasDie && diePoly) {
                        const da = dieMesh.worldToLocal(child.localToWorld(outlineCorners[ci].clone()));
                        const db = dieMesh.worldToLocal(child.localToWorld(outlineCorners[(ci + 1) % 4].clone()));
                        if ((da.y <= dieBaseY || db.y <= dieBaseY) && checkSegmentBoxIntersect(da, db, -35, 35, -400, dieBaseY)) {
                            meshCollided = true;
                            hasBedColl = true;
                            break;
                        }
                    }

                    const midDist = Math.hypot((ca.x + cb.x) / 2, (ca.y + cb.y) / 2);
                    if (isWorkZone && midDist <= contactSafeDist) continue;

                    for (let pi = 0, pj = punchPoly.length - 1; pi < punchPoly.length; pj = pi++) {
                        const ppa = punchPoly[pi];
                        const ppb = punchPoly[pj];

                        if (isWorkZone && Math.hypot((ppa.x + ppb.x) / 2, (ppa.y + ppb.y) / 2) <= contactSafeDist) continue;

                        if (checkSegmentsIntersect(ca, cb, ppa, ppb)) {
                            meshCollided = true;
                            hasPunchColl = true;
                            break;
                        }
                    }
                    if (meshCollided) break;
                }
            }

            if (meshCollided) {
                collisions.push(child);
                const label = child.userData.label || (uType === 'segment' ? `Сегмент ${child.userData.segIdx + 1}` : `Гиб ${child.userData.bendIdx + 1}`);
                collidingLabels.add(label);
            }
        });

        let hasSupportError = false;
        const isSheetRestingOnDie = (ST.simCurrentStep >= 0 && (typeof ST.simBendFrac !== 'undefined' ? ST.simBendFrac === 0.0 : ST.simProgress < 0.25));
        if (hasDie && isSheetRestingOnDie) {
            let sheetMinX = Infinity, sheetMaxX = -Infinity;
            let minChild = null, maxChild = null;

            sheetGroup.traverse(child => {
                if (!child.isMesh) return;
                if (child === punchMesh || child === dieMesh) return;
                if (!child.userData || !child.userData.type) return;
                if (child.userData.type !== 'segment') return;

                const g = child.geometry;
                if (g && g.attributes && g.attributes.position) {
                    const pos = g.attributes.position;
                    for (let k = 0; k < pos.count; k++) {
                        const wp = child.localToWorld(new THREE.Vector3(pos.getX(k), pos.getY(k), pos.getZ(k)));
                        const lp = dieMesh.worldToLocal(wp);
                        if (lp.x < sheetMinX) { sheetMinX = lp.x; minChild = child; }
                        if (lp.x > sheetMaxX) { sheetMaxX = lp.x; maxChild = child; }
                    }
                }
            });

            const minSupport = halfV + 3.0;
            if (isFinite(sheetMinX) && sheetMinX > -minSupport) {
                hasSupportError = true;
                if (minChild) {
                    collisions.push(minChild);
                    const label = minChild.userData.label || 'Край полки';
                    collidingLabels.add(`${label} висит в воздухе`);
                }
            }
            if (isFinite(sheetMaxX) && sheetMaxX < minSupport) {
                hasSupportError = true;
                if (maxChild) {
                    collisions.push(maxChild);
                    const label = maxChild.userData.label || 'Край полки';
                    collidingLabels.add(`${label} висит в воздухе`);
                }
            }
        }

        if (collisions.length > 0) {
            ST.hasCollision = true;
            const withdrawalAdvisory = isWithdrawalPhase && (hasPunchColl || hasRamColl) && !hasDieColl && !hasBedColl && !hasSupportError;
            collisionMaterial.color.setHex(withdrawalAdvisory ? 0xf59e0b : 0xff2222);
            collisionMaterial.emissive.setHex(withdrawalAdvisory ? 0xb45309 : 0xff0000);
            collisions.forEach(mesh => {
                if (!mesh.userData._origMaterial) {
                    mesh.userData._origMaterial = mesh.material;
                }
                mesh.material = collisionMaterial;
            });

            if (badge) {
                const text = document.getElementById('collisionText');
                if (text) {
                    const listStr = Array.from(collidingLabels).join(', ');
                    let toolLabel = 'Коллизия инструмента';
                    if (withdrawalAdvisory) toolLabel = 'Контакт при отводе — не блокирует выполнимость';
                    else if (hasSupportError) toolLabel = 'Край материала висит в воздухе (нет опоры на матрицу V' + V + ')';
                    else if (hasRamColl) toolLabel = 'Коллизия: Верхняя балка пресса';
                    else if (hasBedColl) toolLabel = 'Коллизия: Стол станка';
                    else if (hasPunchColl && hasDieColl) toolLabel = 'Коллизия: Пуансон и матрица';
                    else if (hasDieColl) toolLabel = 'Коллизия: Матрица';
                    else if (hasPunchColl) toolLabel = 'Коллизия: Пуансон';
                    text.textContent = `${toolLabel}: ${listStr}`;
                }
                badge.classList.toggle('withdrawal', withdrawalAdvisory);
                badge.classList.add('show');
            }
            if (punchBtn) punchBtn.classList.toggle('collision', !withdrawalAdvisory);
            if (ST.simCurrentStep >= 0 && !withdrawalAdvisory && statusDot && statusTextEl) {
                statusDot.className = 'status-dot status-error';
                ST.simObservedHardCollision = `Коллизия в текущем положении: ${document.getElementById('collisionText')?.textContent || 'проверьте траекторию'}`;
                statusTextEl.textContent = ST.simObservedHardCollision;
            }
        } else {
            if (badge) badge.classList.remove('show', 'withdrawal');
            if (punchBtn) punchBtn.classList.remove('collision');
        }
        return ST.hasCollision;
    }

    function init3D() {
        const wrapper = document.getElementById('drawingArea');
        scene = new THREE.Scene();
        scene.background = null;
        scene.fog = new THREE.FogExp2(0x1b2029, 0.00012);

        gridHelper = new THREE.GridHelper(2400, 96, 0x65768b, 0x465362);
        gridHelper.material.opacity = 0;
        gridHelper.material.transparent = true;
        gridHelper.position.y = -4;
        scene.add(gridHelper);

        const floorGeo = new THREE.PlaneGeometry(1200, 1200);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0x141920, roughness: 0.85, metalness: 0.1, transparent: true, opacity: 0, depthWrite:false
        });
        floorMesh = new THREE.Mesh(floorGeo, floorMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.y = -0.6;
        floorMesh.receiveShadow = true;
        scene.add(floorMesh);

        const ambient = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambient);
        const hemi = new THREE.HemisphereLight(0xffffff, 0x444455, 0.8);
        scene.add(hemi);

        const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
        dirLight.position.set(150, 300, 200);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.left = -400; dirLight.shadow.camera.right = 400;
        dirLight.shadow.camera.top = 400; dirLight.shadow.camera.bottom = -400;
        dirLight.shadow.bias = -0.001;
        scene.add(dirLight);

        const fillLight = new THREE.DirectionalLight(0xcce0ff, 0.6);
        fillLight.position.set(-200, 150, -150);
        scene.add(fillLight);

        camera = new THREE.PerspectiveCamera(40, wrapper.clientWidth / wrapper.clientHeight, 1, 25000);
        camera.position.set(160, 140, 220);

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.toneMapping = THREE.ReinhardToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = false;
        renderer.domElement.id = 'webglCanvas';
        renderer.domElement.style.position = 'absolute';
        renderer.domElement.style.top = '0';
        renderer.domElement.style.left = '0';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.outline = 'none';

        wrapper.insertBefore(renderer.domElement, wrapper.firstChild);

        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 15;
        controls.maxDistance = 12000;
        controls.maxPolarAngle = Math.PI * 0.96;

        sheetGroup = new THREE.Group();
        scene.add(sheetGroup);

        let pointerDownX = 0, pointerDownY = 0;
        const raycaster = new THREE.Raycaster();
        const mouseVec = new THREE.Vector2();

        renderer.domElement.addEventListener('pointerdown', (e) => {
            pointerDownX = e.clientX;
            pointerDownY = e.clientY;
        });

        renderer.domElement.addEventListener('pointerup', (e) => {
            if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 5) return;

            const rect = renderer.domElement.getBoundingClientRect();
            mouseVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            mouseVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

            raycaster.setFromCamera(mouseVec, camera);
            const intersects = raycaster.intersectObjects(sheetGroup.children, true);

            for (let hit of intersects) {
                if (!hit.object || !hit.object.userData) continue;
                const ud = hit.object.userData;

                if (ud.type === 'freeEdge' && ud.faceId && ud.side) {
                    if (C && C.onAddFlangeFrom3D) C.onAddFlangeFrom3D(ud.faceId, ud.side);
                    break;
                }
                if ((ud.type === 'face' || (ud.type === 'label' && ud.targetType === 'face')) && ud.faceId) {
                    if (C && C.onSelectFaceFrom3D) C.onSelectFaceFrom3D(ud.faceId);
                    break;
                }

                let targetSeg = undefined;
                if (ud.type === 'segment' && ud.segIdx !== undefined) {
                    targetSeg = ud.segIdx;
                } else if (ud.type === 'label' && ud.targetType === 'segment' && ud.segIdx !== undefined) {
                    targetSeg = ud.segIdx;
                }

                if (targetSeg !== undefined) {
                    C.focusSegmentInEditor(targetSeg);
                    break;
                }

                let targetBend = undefined;
                if (ud.type === 'bendArc' && ud.bendIdx !== undefined) {
                    targetBend = ud.bendIdx;
                } else if (ud.type === 'label' && ud.targetType === 'bend' && ud.bendIdx !== undefined) {
                    targetBend = ud.bendIdx;
                }

                if (targetBend !== undefined) {
                    C.selectBendInEditor(targetBend);
                    break;
                }
            }
        });

        startRenderLoop();

        new ResizeObserver(() => {
            if(!wrapper.clientWidth || !wrapper.clientHeight) return;
            camera.aspect = wrapper.clientWidth / wrapper.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(wrapper.clientWidth, wrapper.clientHeight);
        }).observe(wrapper);
    }

    let lastRenderTime = performance.now();
    function startRenderLoop() {
        if (renderLoopRunning) return;
        renderLoopRunning = true;
        lastRenderTime = performance.now();
        function animate() {
            if (!renderLoopRunning) return;
            requestAnimationFrame(animate);
            const now = performance.now();
            const dt = Math.min((now - lastRenderTime) / 1000, 0.1);
            lastRenderTime = now;

            var simController = KB.simulation && KB.simulation.controller;
            if (simController && simController.isPlaying) {
                simController.tick(dt);
            }
            if (ST.showLabels && sheetGroup) {
                updateSpriteScales();
            }
            controls.update();
            // Avoid re-rendering static geometry while the editor is idle.
            if(KB.workbench?.quickRender()){animate.signature=null;return}
            if (!sheetGroup) return;
            const signature = [camera.position.toArray(), camera.quaternion.toArray(), camera.aspect,
                renderer.domElement.width,renderer.domElement.height, sheetGroup.children[0]?.id,
                ST.punchEnabled,ST.showLabels,ST.partTurned,ST.simCurrentStep,ST.foldFactor].join('/');
            if (animate.signature === signature && !simController?.isPlaying && now-animate.time < 800) return;
            animate.signature=signature;animate.time=now;
            KB.workbench?.toneTools();renderer.render(scene, camera);
            if(KB.workbench && (ST.foldFactor===1||ST.foldFactor===0))KB.workbench.dimensions(camera,sheetGroup);
        }
        animate();
    }

    function stopRenderLoop() {
        renderLoopRunning = false;
    }

    function build3DSheet(geom, dims, customAnglesMap = null, alignBendIdx = -1, turnPart = false) {
        if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
        if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
        disposeGroup(sheetGroup);

        if (!geom || dims.segments.length === 0) return;

        const S = geom.S;
        const Ri = geom.R;
        const W = C.getBendLength();
        const matKey = geom.matKey;

        const matProps = {
            steel:     { color: 0x8899a6, roughness: 0.45, metalness: 0.65 },
            stainless: { color: 0xcfd5db, roughness: 0.25, metalness: 0.85 },
            aluminum:  { color: 0xe2e8f0, roughness: 0.35, metalness: 0.55 },
            copper:    { color: 0xcb6d51, roughness: 0.30, metalness: 0.75 }
        };

        const mData = matProps[matKey] || matProps.steel;
        const material = new THREE.MeshStandardMaterial({
            color: mData.color, roughness: mData.roughness, metalness: mData.metalness, side: THREE.DoubleSide
        });

        const bendGeom = geom.bends;
        const segs = dims.segments;
        const bds = dims.bends;

        let currentParent = new THREE.Group();
        sheetGroup.add(currentParent);

        const anchorIdx = Math.floor((segs.length - 1) / 2);
        const sheetFlip = (alignBendIdx >= 0 && bds[alignBendIdx] && bds[alignBendIdx].direction < 0) ? -1 : 1;

        let dPen = 0.0;
        if (alignBendIdx >= 0 && bds[alignBendIdx]) {
            const targetBendDeg = bendGeom[alignBendIdx].bendAngleDeg;
            const activeBendDeg = (customAnglesMap && customAnglesMap[alignBendIdx] !== undefined)
                ? customAnglesMap[alignBendIdx]
                : (customAnglesMap ? 0 : targetBendDeg);
            const activeBendRad = activeBendDeg * Math.PI / 180;
            const V = geom.V || 16;
            dPen = (V / 2) * Math.sin(activeBendRad / 2) * 0.85;
        }
        ST.currentDPen = dPen;

        for (let i = 0; i < segs.length; i++) {
            let leftOSSB = 0, rightOSSB = 0;
            if (i < bendGeom.length) leftOSSB = bendGeom[i].OSSB;
            if (i > 0 && i - 1 < bendGeom.length) rightOSSB = bendGeom[i - 1].OSSB;

            let prevDeltaL = 0;
            if (i > 0 && i - 1 < bendGeom.length) {
                const prevBg = bendGeom[i - 1];
                const prevTarget = prevBg.bendAngleDeg;
                const prevCur = (customAnglesMap && customAnglesMap[i - 1] !== undefined) ? customAnglesMap[i - 1] : (customAnglesMap ? 0 : prevTarget);
                const prevRho = prevTarget > 0 ? Math.min(1, Math.max(0, prevCur / prevTarget)) : 0;
                const prevBA = prevBg.BA || (prevBg.OSSB * 2) || 0.1;
                prevDeltaL = 0.5 * (1 - prevRho) * prevBA;
            }

            let nextDeltaL = 0;
            if (i < bendGeom.length) {
                const nextBg = bendGeom[i];
                const nextTarget = nextBg.bendAngleDeg;
                const nextCur = (customAnglesMap && customAnglesMap[i] !== undefined) ? customAnglesMap[i] : (customAnglesMap ? 0 : nextTarget);
                const nextRho = nextTarget > 0 ? Math.min(1, Math.max(0, nextCur / nextTarget)) : 0;
                const nextBA = nextBg.BA || (nextBg.OSSB * 2) || 0.1;
                nextDeltaL = 0.5 * (1 - nextRho) * nextBA;
            }

            let curLen = (segs[i].length - leftOSSB - rightOSSB) + prevDeltaL + nextDeltaL;
            if (curLen < 0) curLen = 0;

            if (curLen > 0) {
                const box = new THREE.BoxGeometry(curLen, S, W);
                const mesh = new THREE.Mesh(box, material.clone());
                mesh.castShadow = true; mesh.receiveShadow = true;
                mesh.position.set(curLen / 2, 0, 0);
                const segLabel = (i === 0) ? 'Полка 1' : (i === segs.length - 1 ? `Полка ${i + 1}` : `Сегмент ${i + 1}`);
                mesh.userData = { type: 'segment', segIdx: i, netLen: curLen, S: S, label: segLabel };
                if (i === anchorIdx) mesh.userData.isAnchor = true;
                currentParent.add(mesh);

                if (ST.showLabels && alignBendIdx < 0) {
                    const flangeLabel = createTextSprite(`Полка ${i+1}`, 'rgba(59, 130, 246, 0.9)');
                    if (flangeLabel) {
                        flangeLabel.position.set(curLen / 2, S / 2 + 6, 0);
                        flangeLabel.userData = { type: 'label', targetType: 'segment', segIdx: i, baseScale: { x: 18, y: 4.5 } };
                        currentParent.add(flangeLabel);
                    }
                }
            }

            if (i < bendGeom.length) {
                const b = bds[i];
                const bg = bendGeom[i];
                const dir = b.direction * sheetFlip;
                const bendAngleDeg = (customAnglesMap && customAnglesMap[i] !== undefined)
                    ? customAnglesMap[i]
                    : (customAnglesMap ? 0 : bg.bendAngleDeg);
                const bendAngleRad = bendAngleDeg * Math.PI / 180;

                if (bendAngleRad < 0.005) {
                    const punchAnchor = new THREE.Group();
                    punchAnchor.position.set(curLen, dir * (S / 2), 0);
                    punchAnchor.userData = { isPunchAnchor: true, bendIdx: i, dir: dir };
                    currentParent.add(punchAnchor);

                    const nextParent = new THREE.Group();
                    nextParent.position.set(curLen, 0, 0);
                    currentParent.add(nextParent);
                    currentParent = nextParent;
                } else {
                    const punchAnchor = new THREE.Group();
                    const halfAngle = bendAngleRad / 2;
                    const punchPosX = curLen + Ri * Math.sin(halfAngle);
                    const punchPosY = dir * (S / 2 + Ri * (1 - Math.cos(halfAngle)));
                    punchAnchor.position.set(punchPosX, punchPosY, 0);
                    punchAnchor.rotation.z = dir * halfAngle;
                    punchAnchor.userData = { isPunchAnchor: true, bendIdx: i, dir: dir };
                    currentParent.add(punchAnchor);

                    const bendShape = new THREE.Shape();
                    if (dir > 0) {
                        bendShape.absarc(0, Ri + S/2, Ri + S, -Math.PI/2, -Math.PI/2 + bendAngleRad, false);
                        bendShape.lineTo((Ri) * Math.cos(-Math.PI/2 + bendAngleRad), Ri + S/2 + (Ri) * Math.sin(-Math.PI/2 + bendAngleRad));
                        bendShape.absarc(0, Ri + S/2, Ri, -Math.PI/2 + bendAngleRad, -Math.PI/2, true);
                    } else {
                        bendShape.absarc(0, -Ri - S/2, Ri + S, Math.PI/2, Math.PI/2 - bendAngleRad, true);
                        bendShape.lineTo((Ri) * Math.cos(Math.PI/2 - bendAngleRad), -Ri - S/2 + (Ri) * Math.sin(Math.PI/2 - bendAngleRad));
                        bendShape.absarc(0, -Ri - S/2, Ri, Math.PI/2 - bendAngleRad, Math.PI/2, false);
                    }

                    const extSettings = { depth: W, bevelEnabled: false, curveSegments: Math.max(16, Math.ceil(bendAngleDeg / 4)) };
                    const bGeom = new THREE.ExtrudeGeometry(bendShape, extSettings);
                    bGeom.translate(0, 0, -W/2);

                    const bMesh = new THREE.Mesh(bGeom, material.clone());
                    bMesh.castShadow = true; bMesh.receiveShadow = true;
                    bMesh.position.set(curLen, 0, 0);
                    bMesh.userData = { type: 'bendArc', bendIdx: i, dir: dir, Ri: Ri, S: S, bendAngleRad: bendAngleRad, label: `Гиб ${i + 1}` };
                    currentParent.add(bMesh);

                    if (ST.showLabels && alignBendIdx < 0) {
                        const bendLabel = createTextSprite(`Гиб ${i+1}`, 'rgba(245, 158, 11, 0.9)');
                        if (bendLabel) {
                            const yOffset = dir > 0 ? (Ri + S) + 6 : -(Ri + S) - 6;
                            bendLabel.position.set(curLen, yOffset, 0);
                            bendLabel.userData = { type: 'label', targetType: 'bend', bendIdx: i, baseScale: { x: 18, y: 4.5 } };
                            currentParent.add(bendLabel);
                        }
                    }

                    const nextParent = new THREE.Group();
                    const pivotX = curLen;
                    const pivotY = dir > 0 ? (Ri + S/2) : (-Ri - S/2);

                    nextParent.position.set(pivotX, pivotY, 0);
                    nextParent.rotation.z = dir * bendAngleRad;

                    const shiftBack = new THREE.Group();
                    shiftBack.position.set(0, -pivotY, 0);
                    nextParent.add(shiftBack);

                    currentParent.add(nextParent);
                    currentParent = shiftBack;
                }
            }
        }

        sheetGroup.position.set(0, 0, 0);
        sheetGroup.rotation.set(0, 0, 0);
        sheetGroup.updateMatrixWorld(true);

        if (alignBendIdx >= 0) {
            // Точное совмещение активного гиба с осью инструмента в плоскости XY
            let targetAnchor = null;
            sheetGroup.traverse(child => {
                if (child.userData && child.userData.isPunchAnchor && child.userData.bendIdx === alignBendIdx) {
                    targetAnchor = child;
                }
            });

            if (targetAnchor) {
                const anchorWorldQuat = new THREE.Quaternion();
                targetAnchor.getWorldQuaternion(anchorWorldQuat);
                sheetGroup.quaternion.copy(anchorWorldQuat.invert());
                sheetGroup.updateMatrixWorld(true);

                const anchorWorldPos = new THREE.Vector3();
                targetAnchor.getWorldPosition(anchorWorldPos);
                sheetGroup.position.x -= anchorWorldPos.x;
                sheetGroup.position.y += (-dPen - anchorWorldPos.y);
                sheetGroup.position.z -= anchorWorldPos.z;
                sheetGroup.updateMatrixWorld(true);

                if (turnPart) {
                    // Поворот заготовки на 180° вокруг вертикальной оси Y,
                    // проходящей через активный гиб. Пуансон и матрица не вращаются.
                    const turnQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
                    const pivot = new THREE.Vector3(0, -dPen, 0);
                    const groupOffset = sheetGroup.position.clone().sub(pivot).applyQuaternion(turnQ);
                    sheetGroup.position.copy(pivot).add(groupOffset);
                    sheetGroup.quaternion.premultiply(turnQ);
                    sheetGroup.updateMatrixWorld(true);
                }
            }
        } else {
            // Единая ориентация готовой детали в плоскости XY (опорная полка горизонтальна, длина гиба L по оси Z)
            let accumAngle = 0;
            for(let i = 0; i < anchorIdx; i++) {
                accumAngle += bds[i].direction * (bendGeom[i].bendAngleDeg * Math.PI / 180);
            }
            sheetGroup.rotation.z = -accumAngle;
            sheetGroup.updateMatrixWorld(true);

            const bbox = new THREE.Box3().setFromObject(sheetGroup);
            const center = new THREE.Vector3();
            bbox.getCenter(center);

            sheetGroup.position.x -= center.x;
            sheetGroup.position.y -= bbox.min.y;
            sheetGroup.position.z -= center.z;
            sheetGroup.updateMatrixWorld(true);
        }
    }


    function animateCamera(targetPos, targetTarget, durationMs) {
        if (!camera || !controls) return;
        if (animId) cancelAnimationFrame(animId);

        const startPos = camera.position.clone();
        const startTarget = controls.target.clone();

        const startSpherical = new THREE.Spherical().setFromVector3(startPos.clone().sub(startTarget));
        const endSpherical = new THREE.Spherical().setFromVector3(targetPos.clone().sub(targetTarget));

        let dTheta = endSpherical.theta - startSpherical.theta;
        while (dTheta > Math.PI) { endSpherical.theta -= 2 * Math.PI; dTheta = endSpherical.theta - startSpherical.theta; }
        while (dTheta < -Math.PI) { endSpherical.theta += 2 * Math.PI; dTheta = endSpherical.theta - startSpherical.theta; }

        const startTime = performance.now();
        const duration = durationMs || 450;

        function animateView(time) {
            const elapsed = time - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const ease = progress < 0.5
                ? 2 * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 2) / 2;

            const theta = startSpherical.theta + (endSpherical.theta - startSpherical.theta) * ease;
            const phi = startSpherical.phi + (endSpherical.phi - startSpherical.phi) * ease;
            const radius = startSpherical.radius + (endSpherical.radius - startSpherical.radius) * ease;

            const currentSpherical = new THREE.Spherical(radius, phi, theta);
            camera.position.setFromSpherical(currentSpherical).add(targetTarget);
            controls.target.lerpVectors(startTarget, targetTarget, ease);
            controls.update();

            if (progress < 1) {
                animId = requestAnimationFrame(animateView);
            }
        }
        animId = requestAnimationFrame(animateView);
    }


    function setActiveView(id) {
        document.querySelectorAll('.view-controls .view-btn-3d:not(.punch-btn):not(.punch-flip-btn):not(.help-btn)').forEach(function (b) {
            b.classList.remove('active');
        });
        var btn = document.getElementById(id);
        if (btn) btn.classList.add('active');
    }

    function fitView(animate, durationMs) {
        if (!scene || !sheetGroup) return;
        var bbox = new THREE.Box3().setFromObject(sheetGroup);
        var size = bbox.getSize(new THREE.Vector3());
        var center = bbox.getCenter(new THREE.Vector3());
        var maxDim = Math.max(size.x, size.y, size.z, 80);
        if (ST.simCurrentStep >= 0 || ST.punchEnabled) maxDim = Math.max(maxDim,310) * 1.22;
        var targetPos = new THREE.Vector3(center.x + maxDim * 1.1, center.y + maxDim * 0.9, center.z + maxDim * 1.3);
        if (ST.mode === 'box' && ST.simCurrentStep < 0 && !ST.punchEnabled) {
            var a = new THREE.Vector3(0.59,0.94,1.15).normalize();
            var across = new THREE.Vector3(a.z,0,-a.x).normalize();
            var up = new THREE.Vector3().crossVectors(a,across);
            var extent = function(v){return Math.abs(v.x)*size.x+Math.abs(v.y)*size.y+Math.abs(v.z)*size.z;};
            var dist = Math.max(extent(up),extent(across)/camera.aspect)*1.98+extent(a)*0.22;
            targetPos.copy(center).addScaledVector(a,dist);
        }
        if (animate) {
            animateCamera(targetPos, center, durationMs || 650);
        } else {
            if (animId) { cancelAnimationFrame(animId); animId = null; }
            camera.position.copy(targetPos);
            controls.target.copy(center);
            controls.update();
        }
        setActiveView('viewReset');
    }

    function resetView() {
        fitView(true, 450);
    }

    function sideView() {
        if (!scene || !sheetGroup) return;
        var bbox = new THREE.Box3().setFromObject(sheetGroup);
        var size = bbox.getSize(new THREE.Vector3());
        var center = bbox.getCenter(new THREE.Vector3());
        var L = C.getBendLength();
        var showTools = ST.punchEnabled || (ST.simCurrentStep >= 0);
        var profileSpan = Math.max(size.x, size.y, showTools ? 240 : 90);
        var distFromEnd = profileSpan * 2.1;
        var targetEnd = new THREE.Vector3(center.x, center.y, L / 2);
        animateCamera(
            new THREE.Vector3(center.x, center.y, L / 2 + distFromEnd),
            targetEnd
        );
        setActiveView('viewSide');
    }

    function topView(durationMs) {
        if (!scene || !sheetGroup) return;
        var bbox = new THREE.Box3().setFromObject(sheetGroup);
        var size = bbox.getSize(new THREE.Vector3());
        var center = bbox.getCenter(new THREE.Vector3());
        var maxDim = Math.max(size.x, size.y, size.z, 80);
        // dx = 0, dz = +0.01 гарантирует, что ось X (W = ...) строго горизонтальна на экране!
        animateCamera(
              new THREE.Vector3(center.x, center.y + Math.max(size.x/camera.aspect,size.z,80) * 1.93, center.z + 0.01),
            center,
            durationMs || 550
        );
        setActiveView('viewTop');
    }

    function showCanvas() {
        var canvas = document.getElementById('webglCanvas');
        if (canvas) canvas.style.display = 'block';
    }

    function hideCanvas() {
        var canvas = document.getElementById('webglCanvas');
        if (canvas) canvas.style.display = 'none';
    }


    function clearSegmentedPunch() {
        if (segmentedPunchGroup) {
            if (segmentedPunchGroup.parent) segmentedPunchGroup.parent.remove(segmentedPunchGroup);
            if (KB.threeTooling) KB.threeTooling.disposeObject(segmentedPunchGroup);
            segmentedPunchGroup = null;
        }
    }

    function build3DSheetTree(tree, geom, customAnglesMap, alignBendIdx, turnPart) {
        if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
        if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
        clearSegmentedPunch();
        disposeGroup(sheetGroup);
        lastTreeKin = null;

        if (!tree || !tree.root || !geom || !KB.threeTree) return null;

        var res = KB.threeTree.buildSheetTree(
            sheetGroup,
            tree,
            geom,
            customAnglesMap || null,
            alignBendIdx === undefined ? -1 : alignBendIdx,
            !!turnPart,
            {
                showLabels: ST.showLabels,
                selectedFaceId: ST.selectedFaceId === 'root' ? 'none' : ST.selectedFaceId,
                selectedBendIdx: ST.selectedBendIdx,
                createTextSprite: createTextSprite
            }
        );
        if (res) {
            ST.currentDPen = res.dPen || 0;
            lastTreeKin = res.kin || null;
        }
        return res;
    }

    function updatePunchAndDieTree(activeBendIdx, punchYOffset, punchPlan, forcePartTurned) {
        var punchHint = document.getElementById('punchHint');
        var punchFlipBtn = document.getElementById('viewPunchFlipBtn');
        var showTools = ST.punchEnabled || (ST.simCurrentStep >= 0);

        if (gridHelper) gridHelper.visible = !showTools;
        if (floorMesh) floorMesh.visible = !showTools;

        if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
        clearSegmentedPunch();

        if (!showTools) {
            if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
            if (punchHint) punchHint.classList.remove('show');
            if (punchFlipBtn) punchFlipBtn.style.display = 'none';
            return;
        }

        var bends = ST.sheetTree ? KB.model.tree.listBends(ST.sheetTree) : [];
        var bIdx = (activeBendIdx !== undefined && activeBendIdx >= 0) ? activeBendIdx : ST.selectedBendIdx;
        if (bIdx < 0 || bIdx >= bends.length) {
            if (bends.length > 0) bIdx = 0;
            else {
                if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
                if (punchHint) punchHint.classList.add('show');
                return;
            }
        }
        if (punchHint) punchHint.classList.remove('show');

        if (punchFlipBtn) {
            punchFlipBtn.style.display = 'flex';
            punchFlipBtn.disabled = ST.simCurrentStep >= 0;
            punchFlipBtn.classList.toggle('active', forcePartTurned !== null && forcePartTurned !== undefined ? forcePartTurned : ST.partTurned);
        }

        var bInfo = bends[bIdx];
        var isAcute = bInfo.angle < 85;
        var punchType = (ST.manualPunch && ST.manualPunch !== 'auto') ? ST.manualPunch : (isAcute ? 'acute' : 'gooseneck');
        var plan = punchPlan || null;

        if (ST.simSolverResult && ST.simSolverResult.sequence && ST.simSolverResult.sequence.length > 0) {
            var stItem = (ST.simCurrentStep >= 0 && ST.simSolverResult.sequence[ST.simCurrentStep])
                ? ST.simSolverResult.sequence[ST.simCurrentStep]
                : ST.simSolverResult.sequence.find(function (s) { return s.bendIndex === bIdx; });
            if (stItem) {
                if (ST.manualPunch === 'auto' && stItem.punchType) punchType = stItem.punchType;
                if (!plan && stItem.punchPlan) plan = stItem.punchPlan;
            }
        }
        if (!plan && KB.solver && KB.solver.punchSegments) {
            plan = KB.solver.punchSegments.selectPunchSegments(bInfo.edgeLength, null);
        }
        ST.simPunchPlan = plan;

        var V = C.getDieV();
        var S = C.getThickness();
        var dPen = ST.currentDPen || 0.0;
        var dieLen = Math.max(20, bInfo.edgeLength);

        segmentedPunchGroup = KB.threeTooling.createSegmentedPunchGroup(
            plan,
            punchType,
            createGooseneckPunchShape,
            createAcutePunchShape
        );
        segmentedPunchGroup.position.set(0, (punchYOffset || 0) - dPen, 0);
        scene.add(segmentedPunchGroup);

        var dMesh = getDieMesh(dieLen, V, punchType === 'acute');
        dMesh.position.set(0, -S, 0);
        dMesh.rotation.set(0, 0, 0);
        scene.add(dMesh);
    }

    function checkTreeCollisionView(geom, punchYOffset) {
        ST.hasCollision = false;
        var badge = document.getElementById('collisionBadge');
        var punchBtn = document.getElementById('viewPunchBtn');

        if (sheetGroup) {
            sheetGroup.traverse(function (child) {
                if (child.isMesh && child.userData && child.userData._origMaterial) {
                    child.material = child.userData._origMaterial;
                }
            });
        }

        if (!lastTreeKin || !geom || !KB.solver || !KB.solver.kinematics3D) {
            if (badge) badge.classList.remove('show', 'withdrawal');
            if (punchBtn) punchBtn.classList.remove('collision');
            return false;
        }

        var showTools = ST.punchEnabled || (ST.simCurrentStep >= 0);
        var res = null;

        if (!showTools || !lastTreeKin.activeBend) {
            res = KB.solver.kinematics3D.checkSelfCollisions3D(lastTreeKin.faces, geom.S);
        } else {
            var punchType = (ST.manualPunch && ST.manualPunch !== 'auto') ? ST.manualPunch : 'gooseneck';
            if (ST.simSolverResult && ST.simSolverResult.sequence && ST.simCurrentStep >= 0 && ST.simSolverResult.sequence[ST.simCurrentStep]) {
                punchType = ST.simSolverResult.sequence[ST.simCurrentStep].punchType || punchType;
            }
            res = KB.solver.kinematics3D.checkTreeCollision3D(
                lastTreeKin, geom, ST.simPunchPlan, punchType, punchType === 'acute', punchYOffset || 0
            );
        }

        var isWithdrawalPhase = ST.simCurrentStep >= 0 && ST.simPhaseType === 'withdraw';
        if (res && res.collides) {
            ST.hasCollision = true;
            var withdrawalAdvisory = isWithdrawalPhase && (res.tool === 'punch' || res.tool === 'ram');
            if (res.tool === 'self' && sheetGroup) {
                sheetGroup.traverse(function (child) {
                    if (child.isMesh && child.userData && child.userData.type === 'face' &&
                        (child.userData.faceId === res.faceAId || child.userData.faceId === res.faceBId)) {
                        if (!child.userData._origMaterial) child.userData._origMaterial = child.material;
                        child.material = collisionMaterial;
                    }
                });
            }
            if (badge) {
                var text = document.getElementById('collisionText');
                if (text) {
                    var tLabel = withdrawalAdvisory ? 'Контакт при отводе — не блокирует'
                        : (res.tool === 'self' ? 'Самопересечение граней'
                        : (res.tool === 'die_support' ? 'Нет опоры на матрицу'
                        : (res.tool === 'ram' ? 'Коллизия: Верхняя балка'
                        : (res.tool === 'bed' ? 'Коллизия: Стол станка'
                        : (res.tool === 'die' ? 'Коллизия: Матрица' : 'Коллизия: Пуансон')))));
                    text.textContent = tLabel + ': ' + (res.label || '');
                }
                badge.classList.toggle('withdrawal', withdrawalAdvisory);
                badge.classList.add('show');
            }
            if (punchBtn) punchBtn.classList.toggle('collision', !withdrawalAdvisory);
        } else {
            if (badge) badge.classList.remove('show', 'withdrawal');
            if (punchBtn) punchBtn.classList.remove('collision');
        }
        return ST.hasCollision;
    }

    function buildFlatTree3D(flatPattern, geom) {
        if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
        if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
        clearSegmentedPunch();
        disposeGroup(sheetGroup);
        lastTreeKin = null;
        if (gridHelper) gridHelper.visible = true;
        if (floorMesh) floorMesh.visible = true;
        var badge = document.getElementById('collisionBadge');
        if (badge) badge.classList.remove('show', 'withdrawal');
        if (!flatPattern || !geom || !KB.threeFlat) return null;
        return KB.threeFlat.buildTreeFlat3D(sheetGroup, flatPattern, geom, ST.simSolverResult);
    }

    function buildFlatProfile3D(geom, dims, totalLen, bendLength) {
        if (punchMesh && punchMesh.parent) punchMesh.parent.remove(punchMesh);
        if (dieMesh && dieMesh.parent) dieMesh.parent.remove(dieMesh);
        clearSegmentedPunch();
        disposeGroup(sheetGroup);
        lastTreeKin = null;
        if (gridHelper) gridHelper.visible = true;
        if (floorMesh) floorMesh.visible = true;
        var badge = document.getElementById('collisionBadge');
        if (badge) badge.classList.remove('show', 'withdrawal');
        if (!geom || !dims || !KB.threeFlat) return null;
        return KB.threeFlat.buildProfileFlat3D(sheetGroup, geom, dims, totalLen, bendLength, ST.simSolverResult);
    }

    function initThree(context) {
        if (scene) return;
        C = context;
        init3D();
    }

    KB.three = Object.freeze({
        init: initThree,
        liveScene:()=>({camera,controls,renderer,sheetGroup,scene,punchMesh,dieMesh,segmentedPunchGroup,lastTreeKin}),
        cancelCamera:()=>{cancelAnimationFrame(animId);animId=null},
        clearSheet:()=>disposeGroup(sheetGroup),
        isReady: function () { return !!scene; },
        buildSheet: build3DSheet,
        buildSheetTree: build3DSheetTree,
        buildFlatTree3D: buildFlatTree3D,
        buildFlatProfile3D: buildFlatProfile3D,
        updatePunchAndDie: updatePunchAndDie,
        updatePunchAndDieTree: updatePunchAndDieTree,
        updatePunch: updatePunch,
        checkCollision: checkPunchCollision,
        checkTreeCollisionView: checkTreeCollisionView,
        start: startRenderLoop,
        stop: stopRenderLoop,
        showCanvas: showCanvas,
        hideCanvas: hideCanvas,
        fitView: fitView,
        zoom: function(scale) { camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target); controls.update(); },
        resetView: resetView,
        sideView: sideView,
        topView: topView
    });
})(window.KB = window.KB || {});

