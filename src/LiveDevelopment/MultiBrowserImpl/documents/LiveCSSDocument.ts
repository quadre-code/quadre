/*
 * Copyright (c) 2012 - 2017 Adobe Systems Incorporated. All rights reserved.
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

/*jslint regexp: true */

/**
 * LiveCSSDocument manages a single CSS source document
 *
 * # EDITING
 *
 * Editing the document will cause the style sheet to be reloaded in the browser,
 * which immediately updates the appearance of the rendered document.
 *
 * # HIGHLIGHTING
 *
 * DOM nodes corresponding to the rule at the current cursor position are highlighted.
 *
 * # EVENTS
 *
 * LiveCSSDocument dispatches these events:
 *  deleted - When the file for the underlying Document has been deleted. The
 *      2nd argument to the listener will be this LiveCSSDocument.
 */

import * as _ from "lodash";
import * as CSSUtils from "language/CSSUtils";
import LiveDocument = require("LiveDevelopment/MultiBrowserImpl/documents/LiveDocument");
import * as PathUtils from "thirdparty/path-utils/path-utils";

import type { Document } from "document/Document";

interface CSSDocument extends Document {
    url: string;
}

/**
 * @constructor
 * @see LiveDocument
 * @param {LiveDevProtocol} protocol The protocol to use for communicating with the browser.
 * @param {function(string): string} urlResolver A function that, given a path on disk, should return
 *     the URL that Live Development serves that path at.
 * @param {Document} doc The Brackets document that this live document is connected to.
 * @param {?Editor} editor If specified, a particular editor that this live document is managing.
 *     If not specified initially, the LiveDocument will connect to the editor for the given document
 *     when it next becomes the active editor.
 */
class LiveCSSDocument extends LiveDocument {
    public parentClass = LiveDocument.prototype;

    constructor(protocol, urlResolver, doc, editor, roots) {
        super(protocol, urlResolver, doc, editor, roots);

        // Add a ref to the doc since we're listening for change events
        this.doc.addRef();
        this.onChange = this.onChange.bind(this);
        this.onDeleted = this.onDeleted.bind(this);

        this.doc.on("change.LiveCSSDocument", this.onChange);
        this.doc.on("deleted.LiveCSSDocument", this.onDeleted);
        if (editor) {
            this._attachToEditor(editor);
        }
    }

    /**
     * @override
     * Closes the live document, terminating its connection to the browser.
     */
    close(): void {
        this.doc.off(".LiveCSSDocument");
        this.doc.releaseRef();
        this.parentClass.close.call(this);
    }

    /**
     * When the user edits the file, update the stylesheet in the browser and redraw highlights.
     */
    _updateBrowser(): void {
        const docUrl = (this.doc as CSSDocument).url;

        // Determines whether an url() line contains a relative or absolute URL, and makes
        // the URL absolute to the CSS file if it is relative
        function makeUrlsRelativeToCss(match: string, quotationMark, url): string {
            if (PathUtils.isRelativeUrl(url)) {
                const absUrl = PathUtils.makeUrlAbsolute(url, docUrl);
                return "url(" + quotationMark + absUrl + quotationMark + ")";
            }
            return match;
        }

        for (let i = 0; i < this.roots.length; i++) {
            if (docUrl !== this.roots[i].toString()) {
                // if it's not directly included through <link>,
                // reload the original doc
                this.trigger("updateDoc", this.roots[i]);
            } else {
                let docText = this.doc.getText()!;

                // Replace all occurrences of url() where the URL is relative to the CSS file with
                // an absolute URL so it is relative to the CSS file, not the HTML file (see #11936)
                docText = docText.replace(/\burl\(\s*(["']?)([^)\n]+)\1\s*\)/ig, makeUrlsRelativeToCss);
                this.protocol.setStylesheetText(docUrl, docText);
            }
        }
        this.redrawHighlights();
    }

    /**
     * @override
     * Update the highlights in the browser based on the cursor position.
     */
    updateHighlight(): void {
        if (this.isHighlightEnabled() && this.editor) {
            const editor = this.editor;
            const selectors: Array<string> = [];
            _.each(this.editor.getSelections(), function (sel) {
                const selector = CSSUtils.findSelectorAtDocumentPos(editor, (sel.reversed ? sel.end : sel.start));
                if (selector) {
                    selectors.push(selector);
                }
            });
            if (selectors.length) {
                this.highlightRule(selectors.join(","));
            } else {
                this.hideHighlight();
            }
        }
    }

    /**
     * @override
     * Returns true if document edits appear live in the connected browser.
     * @return {boolean}
     */
    isLiveEditingEnabled(): boolean {
        return true;
    }

    /** Event Handlers *******************************************************/

    /**
     * @private
     * Handles edits to the document. Updates the stylesheet in the browser.
     * @param {$.Event} event
     * @param {Editor} editor
     * @param {Object} change
     */
    onChange(event, editor, change): void {
        this._updateBrowser();
    }

    /**
     * @private
     * Handles when the associated CSS document is deleted on disk. Removes the
     * stylesheet from the browser and shuts down the live document.
     * @param {$.Event} event
     */
    onDeleted(event): void {
        // TODO Need to add protocol API to remove the stylesheet from the document.
        //CSSAgent.clearCSSForDocument(this.doc);

        // shut down, since our Document is now dead
        this.close();
        this.trigger("deleted", [this]);
    }

    // Only used for unit testing.
    getSourceFromBrowser(): JQueryPromise<string> {
        const deferred = $.Deferred<string>();

        this.protocol.getStylesheetText((this.doc as CSSDocument).url)
            .then(function (res) {
                deferred.resolve(res.text);
            }, deferred.reject);

        return deferred.promise();
    }
}

// Export the class
export = LiveCSSDocument;
