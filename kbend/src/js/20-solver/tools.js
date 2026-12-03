/* 20-solver: чистые 2D-полигоны оснастки для проверки коллизий. Без DOM и Three.js. */
(function (global) {
    "use strict";

    var KB = global.KB = global.KB || {};

    var PUNCH_GOOSENECK_Y_OFFSET = 1.18402631 - 0.8;
    var TWO_PI = Math.PI * 2;

    var punchGooseneckPoly = null;
    var punchAcutePoly = null;
    var diePolyPointsMap = {};

    function samePoint(a, b) {
        return a.x === b.x && a.y === b.y;
    }

    function ellipsePoint(curve, t) {
        var deltaAngle = curve.aEndAngle - curve.aStartAngle;
        var samePoints = Math.abs(deltaAngle) < Number.EPSILON;

        while (deltaAngle < 0) deltaAngle += TWO_PI;
        while (deltaAngle > TWO_PI) deltaAngle -= TWO_PI;

        if (deltaAngle < Number.EPSILON) {
            if (samePoints) deltaAngle = 0;
            else deltaAngle = TWO_PI;
        }

        if (curve.aClockwise === true && !samePoints) {
            if (deltaAngle === TWO_PI) deltaAngle = -TWO_PI;
            else deltaAngle = deltaAngle - TWO_PI;
        }

        var angle = curve.aStartAngle + t * deltaAngle;
        return {
            x: curve.aX + curve.xRadius * Math.cos(angle),
            y: curve.aY + curve.yRadius * Math.sin(angle)
        };
    }

    function curvePoint(curve, t) {
        if (curve.type === "ellipse") return ellipsePoint(curve, t);
        if (t === 0) return { x: curve.v1.x, y: curve.v1.y };
        if (t === 1) return { x: curve.v2.x, y: curve.v2.y };
        return {
            x: curve.v1.x + (curve.v2.x - curve.v1.x) * t,
            y: curve.v1.y + (curve.v2.y - curve.v1.y) * t
        };
    }

    function curvePoints(curve, divisions) {
        var points = [];
        for (var i = 0; i <= divisions; i++) {
            points.push(curvePoint(curve, i / divisions));
        }
        return points;
    }

    function Shape() {
        this.curves = [];
        this.autoClose = false;
        this.currentPoint = { x: 0, y: 0 };
    }

    Shape.prototype.moveTo = function (x, y) {
        this.currentPoint = { x: x, y: y };
        return this;
    };

    Shape.prototype.lineTo = function (x, y) {
        this.curves.push({
            type: "line",
            v1: { x: this.currentPoint.x, y: this.currentPoint.y },
            v2: { x: x, y: y }
        });
        this.currentPoint = { x: x, y: y };
        return this;
    };

    Shape.prototype.absarc = function (aX, aY, aRadius, aStartAngle, aEndAngle, aClockwise) {
        return this.absellipse(aX, aY, aRadius, aRadius, aStartAngle, aEndAngle, aClockwise);
    };

    Shape.prototype.absellipse = function (aX, aY, xRadius, yRadius, aStartAngle, aEndAngle, aClockwise) {
        var curve = {
            type: "ellipse",
            aX: aX,
            aY: aY,
            xRadius: xRadius,
            yRadius: yRadius,
            aStartAngle: aStartAngle,
            aEndAngle: aEndAngle,
            aClockwise: aClockwise
        };

        if (this.curves.length > 0) {
            var firstPoint = ellipsePoint(curve, 0);
            if (!samePoint(firstPoint, this.currentPoint)) {
                this.lineTo(firstPoint.x, firstPoint.y);
            }
        }

        this.curves.push(curve);
        this.currentPoint = ellipsePoint(curve, 1);
        return this;
    };

    Shape.prototype.closePath = function () {
        if (this.curves.length === 0) return this;
        var firstPoint = curvePoint(this.curves[0], 0);
        var lastPoint = curvePoint(this.curves[this.curves.length - 1], 1);
        if (!samePoint(firstPoint, lastPoint)) {
            this.curves.push({
                type: "line",
                v1: { x: lastPoint.x, y: lastPoint.y },
                v2: { x: firstPoint.x, y: firstPoint.y }
            });
        }
        return this;
    };

    Shape.prototype.getPoints = function (divisions) {
        var points = [];
        var last = null;
        for (var i = 0; i < this.curves.length; i++) {
            var curve = this.curves[i];
            var resolution = curve.type === "ellipse" ? divisions * 2 : 1;
            var pts = curvePoints(curve, resolution);
            for (var j = 0; j < pts.length; j++) {
                var point = pts[j];
                if (last && samePoint(last, point)) continue;
                points.push(point);
                last = point;
            }
        }
        if (this.autoClose && points.length > 1 && !samePoint(points[points.length - 1], points[0])) {
            points.push({ x: points[0].x, y: points[0].y });
        }
        return points;
    };

    function createGooseneckPunchShape() {
        var shape = new Shape();
        var yo = PUNCH_GOOSENECK_Y_OFFSET;

        shape.moveTo(0.589911, 0.643651 - yo);
        shape.lineTo(4.069089, 4.440124 - yo);
        shape.lineTo(-32.224911, 62.522124 - yo);
        var cx = -15.26378619;
        var cy = 73.12024823 - yo;
        var r = 20;
        var startAngle = Math.atan2(62.52212353 - yo - cy, -32.22491093 - cx);
        var endAngle = Math.atan2(92.14112353 - yo - cy, -21.44491093 - cx);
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
        var noseCx = 0.0;
        var noseCy = 0.8;
        var noseR = 0.8;
        var noseStartAngle = Math.atan2(0.643651 - yo - noseCy, -0.589911 - noseCx);
        var noseEndAngle = Math.atan2(0.643651 - yo - noseCy, 0.589911 - noseCx);
        shape.absarc(noseCx, noseCy, noseR, noseStartAngle, noseEndAngle, false);

        return shape;
    }

    function createAcutePunchShape() {
        var shape = new Shape();
        var r = 0.8;
        var halfAngle = (13 * Math.PI) / 180;
        var tanHalf = Math.tan(halfAngle);
        var noseCy = r;

        var xTangent = r * Math.sin(halfAngle);
        var yTangent = noseCy - r * Math.cos(halfAngle);

        var xRight = 7.0;
        var yRight = yTangent + (xRight - xTangent) / tanHalf;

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
        if (type === 'acute') {
            if (!punchAcutePoly) punchAcutePoly = createAcutePunchShape().getPoints(60);
            return punchAcutePoly;
        }
        if (!punchGooseneckPoly) punchGooseneckPoly = createGooseneckPunchShape().getPoints(80);
        return punchGooseneckPoly;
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
        var shape = new Shape();
        var V = 10.0;
        var halfV = V / 2;
        var halfAngle = (42.5 * Math.PI) / 180;
        var vDepth = halfV / Math.tan(halfAngle);
        var R = 2.75;
        var dTop = R * Math.tan((Math.PI / 2 - halfAngle) / 2);
        var xcLeft = -halfV - dTop;
        var xcRight = halfV + dTop;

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
        var shape = new Shape();
        var halfAngle = (dieAngleDeg / 2 * Math.PI) / 180;
        var tanA = Math.tan(halfAngle);

        var halfVtop = vTop / 2;
        var depthTop = halfVtop / tanA;
        var R = getDieShoulderRadius(vTop, dieAngleDeg);
        var dTop = R * Math.tan((Math.PI / 2 - halfAngle) / 2);
        var xcLeft = -halfVtop - dTop;
        var xcRight = halfVtop + dTop;

        shape.moveTo(-30, 0);
        shape.lineTo(xcLeft, 0);
        shape.absarc(xcLeft, -R, R, Math.PI / 2, halfAngle, true);
        shape.lineTo(0, -depthTop);
        shape.lineTo(xcRight - R * Math.cos(halfAngle), -R + R * Math.sin(halfAngle));
        shape.absarc(xcRight, -R, R, Math.PI - halfAngle, Math.PI / 2, true);
        shape.lineTo(30, 0);

        var halfVright = vRight / 2;
        var depthRight = halfVright / tanA;
        shape.lineTo(30, -30 + halfVright);
        shape.lineTo(30 - depthRight, -30);
        shape.lineTo(30, -30 - halfVright);
        shape.lineTo(30, -60);

        var halfVbottom = vBottom / 2;
        var depthBottom = halfVbottom / tanA;
        shape.lineTo(halfVbottom, -60);
        shape.lineTo(0, -60 + depthBottom);
        shape.lineTo(-halfVbottom, -60);
        shape.lineTo(-30, -60);

        var halfVleft = vLeft / 2;
        var depthLeft = halfVleft / tanA;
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
        var key = (isAcute ? 60 : 85) + '_' + V;
        if (!diePolyPointsMap[key]) {
            var shape = getDieShape(V, isAcute);
            diePolyPointsMap[key] = shape.getPoints(50);
        }
        return diePolyPointsMap[key];
    }

    KB.solver = KB.solver || {};
    KB.solver.tools = Object.freeze({
        getPunchPolygon: getPunchPolygon,
        getDiePolygon: getDiePolygon
    });
})(typeof window !== 'undefined' ? window : globalThis);
