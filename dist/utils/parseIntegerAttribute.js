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
exports.parseIntegerAttribute = void 0;
/**
 * Strict conversion of an attribute value (attributes store strings) to an integer.
 *
 * Only an optionally signed integer, surrounded or not by spaces, is accepted.
 * Anything else returns `undefined`, so that the caller keeps its current value:
 * `Number('')` and `Val.set('')` give 0, and a `maxDay` of 0 clears the whole archive.
 * @export
 * @param {unknown} raw the attribute value, usually a string
 * @return {(number | undefined)} the integer, or undefined if the value is not one
 */
function parseIntegerAttribute(raw) {
    if (typeof raw === 'number') {
        return Number.isInteger(raw) ? raw : undefined;
    }
    if (typeof raw !== 'string')
        return undefined;
    const value = raw.trim();
    return /^[-+]?\d+$/.test(value) ? Number(value) : undefined;
}
exports.parseIntegerAttribute = parseIntegerAttribute;
//# sourceMappingURL=parseIntegerAttribute.js.map