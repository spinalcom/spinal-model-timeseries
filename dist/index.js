"use strict";
/*
 * Copyright 2023 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Free Software license Agreement ("Agreement")
 * carefully.
 *
 * This Agreement is a legally binding contract between
 * the Licensee (as defined below) and SpinalCom that
 * sets forth the terms and conditions that govern your
 * use of the Program. By installing and/or using the
 * Program, you agree to abide by all the terms and
 * conditions stated or referenced herein.
 *
 * If you do not agree to abide by these terms and
 * conditions, do not demonstrate your acceptance and do
 * not install or use the Program.
 * You should have received a copy of the license along
 * with this file. If not, see
 * <http://resources.spinalcom.com/licenses.pdf>.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUCKET_WIDTH = exports.hubHasLongRetention = exports.foldBuckets = void 0;
const SpinalServiceTimeseries_1 = require("./timeseries/SpinalServiceTimeseries");
exports.default = SpinalServiceTimeseries_1.SpinalServiceTimeseries;
__exportStar(require("./interfaces/SpinalDateValueArray"), exports);
__exportStar(require("./interfaces/SpinalDateValue"), exports);
__exportStar(require("./interfaces/SpinalTimeSeriesValueType"), exports);
__exportStar(require("./interfaces/TimeSeriesEndpointCfg"), exports);
__exportStar(require("./interfaces/TimeSeriesIntervalDate"), exports);
__exportStar(require("./interfaces/SpinalTimeSeriesLong"), exports);
__exportStar(require("./timeseries/SpinalServiceTimeseries"), exports);
__exportStar(require("./timeseries/SpinalTimeSeriesArchiveDay"), exports);
__exportStar(require("./timeseries/SpinalTimeSeriesArchive"), exports);
__exportStar(require("./timeseries/SpinalTimeSeries"), exports);
__exportStar(require("./SpinalTimeSeriesConfig"), exports);
var native_1 = require("./timeseries/native");
Object.defineProperty(exports, "foldBuckets", { enumerable: true, get: function () { return native_1.foldBuckets; } });
Object.defineProperty(exports, "hubHasLongRetention", { enumerable: true, get: function () { return native_1.hubHasLongRetention; } });
Object.defineProperty(exports, "BUCKET_WIDTH", { enumerable: true, get: function () { return native_1.BUCKET_WIDTH; } });
__exportStar(require("./utils/asyncGenToArray"), exports);
__exportStar(require("./utils/parseIntegerAttribute"), exports);
__exportStar(require("./utils/parseDecimalsAttribute"), exports);
//# sourceMappingURL=index.js.map