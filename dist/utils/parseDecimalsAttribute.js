"use strict";
/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseDecimalsAttribute = exports.MAX_DECIMALS = void 0;
const parseIntegerAttribute_1 = require("./parseIntegerAttribute");
/** the decimals of an endpoint attribute "timeSeries decimals" keep at most (the hub's range) */
exports.MAX_DECIMALS = 9;
/**
 * The value of the endpoint attribute "timeSeries decimals": `0` to `9` (a text or a number), or `none` (any case;
 * also `-1`) for values kept as they come, which gives -1. Anything else gives undefined.
 */
function parseDecimalsAttribute(raw) {
    if (typeof raw === 'string' && raw.trim().toLowerCase() === 'none')
        return -1;
    const value = (0, parseIntegerAttribute_1.parseIntegerAttribute)(raw);
    if (value === undefined || value < -1 || value > exports.MAX_DECIMALS)
        return undefined;
    return value;
}
exports.parseDecimalsAttribute = parseDecimalsAttribute;
//# sourceMappingURL=parseDecimalsAttribute.js.map