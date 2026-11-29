/*
 * Copyright (c) 2015 - 2017 Adobe Systems Incorporated. All rights reserved.
 * Copyright (c) 2018 - present The quadre code authors. All rights reserved.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the "Software"),
 * to deal in the Software without restriction, including without limitation
 * the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 * FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
 * DEALINGS IN THE SOFTWARE.
 *
 */

/// <amd-dependency path="module" name="module"/>

const _                       = brackets.getModule("thirdparty/lodash");
const Mustache                = brackets.getModule("thirdparty/mustache/mustache");
const PreferencesManager      = brackets.getModule("preferences/PreferencesManager");
const Strings                 = brackets.getModule("strings");
const Dialogs                 = brackets.getModule("widgets/Dialogs");
const ExtensionUtils          = brackets.getModule("utils/ExtensionUtils");

import * as HealthDataPreviewDialog from "text!htmlContent/healthdata-preview-dialog.html";
import * as HealthDataManager from "HealthDataManager";

const prefs = PreferencesManager.getExtensionPrefs("healthData");

ExtensionUtils.loadStyleSheet(module, "styles.css");

/**
 * Show the dialog for previewing the Health Data that will be sent.
 */
export function previewHealthData() {
    const result = $.Deferred();

    HealthDataManager.getHealthData().done(function (healthDataObject) {
        let combinedHealthAnalyticsData: any = HealthDataManager.getAnalyticsData();
        let content;
        combinedHealthAnalyticsData = [healthDataObject, combinedHealthAnalyticsData ];
        content = JSON.stringify(combinedHealthAnalyticsData, null, 4);
        content = _.escape(content);
        content = content.replace(/ /g, "&nbsp;");
        content = content.replace(/(?:\r\n|\r|\n)/g, "<br />");

        const hdPref   = prefs.get("healthDataTracking");
        const template = Mustache.render(HealthDataPreviewDialog, {Strings: Strings, content: content, hdPref: hdPref});
        const $template = $(template);

        Dialogs.addLinkTooltips($template);

        Dialogs.showModalDialogUsingTemplate($template).done(function (id) {

            if (id === "save") {
                const newHDPref = $template.find("[data-target]:checkbox").is(":checked");
                if (hdPref !== newHDPref) {
                    prefs.set("healthDataTracking", newHDPref);
                }
            }
        });

        return result.resolve();
    });

    return result.promise();
}
