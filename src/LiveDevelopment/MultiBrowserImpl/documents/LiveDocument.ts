/*
 * Copyright (c) 2014 - 2017 Adobe Systems Incorporated. All rights reserved.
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

import * as EditorManager from "editor/EditorManager";
import * as EventDispatcher from "utils/EventDispatcher";
import * as PreferencesManager from "preferences/PreferencesManager";
import * as _ from "lodash";

import type { Document } from "document/Document";
import type { Editor } from "editor/Editor";
import type * as LiveDevProtocol from "LiveDevelopment/MultiBrowserImpl/protocol/LiveDevProtocol"
import type { LineHandle } from "codemirror";

/**
 * @const
 * CSS class to use for live preview errors.
 * @type {string}
 */
const SYNC_ERROR_CLASS = "live-preview-sync-error";

/**
 * @constructor
 * Base class for managing the connection between a live editor and the browser. Provides functions
 * for subclasses to highlight relevant nodes in the browser, and to mark errors in the editor.
 *
 * Raises these events:
 *     "connect" - when a browser connects from the URL that maps to this live document. Passes the
 *          URL as a parameter.
 *     "errorStatusChanged" - when the status of errors that might prevent live edits from
 *          working (e.g. HTML syntax errors) has changed. Passes a boolean that's true if there
 *          are errors, false otherwise.
 *
 * @param {LiveDevProtocol} protocol The protocol to use for communicating with the browser.
 * @param {function(string): string} urlResolver A function that, given a path on disk, should return
 *     the URL that Live Development serves that path at.
 * @param {Document} doc The Brackets document that this live document is connected to.
 * @param {?Editor} editor If specified, a particular editor that this live document is managing.
 *     If not specified initially, the LiveDocument will connect to the editor for the given document
 *     when it next becomes the active editor.
 */
class LiveDocument extends EventDispatcher.EventDispatcherBase {
    protocol: typeof LiveDevProtocol;
    urlResolver: (path: string) => string;
    doc: Document;
    editor: Editor | null;
    roots;
    _lastHighlight: string | null;
    _errorLineHandles: Array<LineHandle>;
    errors: Array<any>;

    constructor(protocol: typeof LiveDevProtocol, urlResolver: (path: string) => string, doc: Document, editor: Editor, roots?) {
        super();

        this.protocol = protocol;
        this.urlResolver = urlResolver;
        this.doc = doc;
        this.roots = roots || [];

        this._onActiveEditorChange = this._onActiveEditorChange.bind(this);
        this._onCursorActivity = this._onCursorActivity.bind(this);
        this._onHighlightPrefChange = this._onHighlightPrefChange.bind(this);

        (EditorManager as unknown as EventDispatcher.DispatcherEvents).on("activeEditorChange", this._onActiveEditorChange);

        PreferencesManager.stateManager.getPreference("livedev.highlight")
            .on("change", this._onHighlightPrefChange);

        // Redraw highlights when window gets focus. This ensures that the highlights
        // will be in sync with any DOM changes that may have occurred.
        $(window).focus(this._onHighlightPrefChange);

        if (editor) {
            // Attach now
            this._attachToEditor(editor);
        }
    }

    /**
     * Closes the live document, terminating its connection to the browser.
     */
    close(): void {
        this._clearErrorDisplay();
        this._detachFromEditor();
        (EditorManager as unknown as EventDispatcher.DispatcherEvents).off("activeEditorChange", this._onActiveEditorChange);
        PreferencesManager.stateManager.getPreference("livedev.highlight")
            .off("change", this._onHighlightPrefChange);
    }

    /**
     * Returns true if document edits appear live in the connected browser.
     * Should be overridden by subclasses.
     * @return {boolean}
     */
    isLiveEditingEnabled(): boolean {
        return false;
    }

    /**
     * Called to turn instrumentation on or off for this file. Triggered by being
     * requested from the browser. Should be implemented by subclasses if instrumentation
     * is necessary for the subclass's document type.
     * TODO: this doesn't seem necessary...if we're a live document, we should
     * always have instrumentation on anyway.
     * @param {boolean} enabled
     */
    setInstrumentationEnabled(enabled): void {
        // Does nothing in base class.
    }

    /**
     * Returns the instrumented version of the file. By default, just returns
     * the document text. Should be overridden by subclasses for cases if instrumentation
     * is necessary for the subclass's document type.
     * @return {{body: string}} document body
     */
    getResponseData(enabled?): { body: string } {
        return {
            body: this.doc.getText()!
        };
    }

    /**
     * @private
     * Handles changes to the "Live Highlight" preference, switching it on/off in the browser as appropriate.
     */
    _onHighlightPrefChange(): void {
        if (this.isHighlightEnabled()) {
            this.updateHighlight();
        } else {
            this.hideHighlight();
        }
    }

    /**
     * @private
     * Handles when the active editor changes, attaching to the new editor if it's for the current document.
     * @param {$.Event} event
     * @param {?Editor} newActive
     * @param {?Editor} oldActive
     */
    _onActiveEditorChange(event, newActive?: Editor, oldActive?: Editor): void {

        // FIXME: #7 prevents the page to be reloaded when editing JS files.
        //        Temporarily disabling this code to make JS editing work.
        // this._detachFromEditor();

        if (newActive && newActive.document === this.doc) {
            this._attachToEditor(newActive);
        }
    }

    /**
     * @private
     * Attaches to an editor for our associated document when it becomes active.
     * @param {Editor} editor
     */
    _attachToEditor(editor: Editor): void {
        this.editor = editor;

        if (this.editor) {
            this.editor.on("cursorActivity", this._onCursorActivity);
            this.updateHighlight();
        }
    }

    /**
     * @private
     * Detaches from the current editor.
     */
    _detachFromEditor(): void {
        if (this.editor) {
            this.hideHighlight();
            this.editor.off("cursorActivity", this._onCursorActivity);
            this.editor = null;
        }
    }

    /**
     * @private
     * Handles a cursor change in our attached editor. Updates the highlight in the browser.
     * @param {$.Event} event
     * @param {Editor} editor
     */
    _onCursorActivity(event, editor: Editor): void {
        if (!this.editor) {
            return;
        }
        this.updateHighlight();
    }

    /**
     * @private
     * Update errors shown by the live document in the editor. Should be called by subclasses
     * when the list of errors changes.
     */
    _updateErrorDisplay(): void {
        const self = this;

        if (!this.editor) {
            return;
        }

        // Buffer addLineClass DOM changes in a CodeMirror operation
        this.editor._codeMirror.operation(function () {
            // Remove existing errors before marking new ones
            self._clearErrorDisplay();

            self._errorLineHandles = self._errorLineHandles || [];

            self.errors.forEach(function (error) {
                const startLine = error.startPos.line;
                const endLine = error.endPos.line;

                for (let i = startLine; i < endLine + 1; i++) {
                    const lineHandle = self.editor!._codeMirror.addLineClass(i, "wrap", SYNC_ERROR_CLASS);
                    self._errorLineHandles.push(lineHandle);
                }
            });
        });

        this.trigger("errorStatusChanged", !!this.errors.length);
    }

    /**
     * @private
     * Clears the errors shown in the attached editor.
     */
    _clearErrorDisplay(): void {
        const self = this;

        if (!this.editor ||
                !this._errorLineHandles ||
                !this._errorLineHandles.length) {
            return;
        }

        this.editor._codeMirror.operation(function () {
            while (true) {
                // Iterate over all lines that were previously marked with an error
                const lineHandle = self._errorLineHandles.pop();

                if (!lineHandle) {
                    break;
                }

                self.editor!._codeMirror.removeLineClass(lineHandle, "wrap", SYNC_ERROR_CLASS);
            }
        });
    }

    /**
     * Returns true if we should be highlighting.
     * @return {boolean}
     */
    isHighlightEnabled(): boolean {
        return PreferencesManager.getViewState("livedev.highlight");
    }

    /**
     * Called when the highlight in the browser should be updated because the user has
     * changed the selection. Does nothing in base class, should be implemented by subclasses
     * that implement highlighting functionality.
     */
    updateHighlight(): void {
        // Does nothing in base class
    }

    /**
     * Hides the current highlight in the browser.
     * @param {boolean=} temporary If true, this isn't a change of state - we're just about
     *     to re-highlight.
     */
    hideHighlight(temporary?: boolean): void {
        if (!temporary) {
            this._lastHighlight = null;
        }
        this.protocol.evaluate("_LD.hideHighlight()");
    }

    /**
     * Highlight all nodes affected by a CSS rule. Should be called by subclass implementations of
     * `updateHighlight()`.
     * @param {string} name The selector whose matched nodes should be highlighted.
     */
    highlightRule(name: string): void {
        if (this._lastHighlight === name) {
            return;
        }
        this._lastHighlight = name;
        this.protocol.evaluate("_LD.highlightRule(" + JSON.stringify(name) + ")");
    }

    /**
     * Highlight all nodes with 'data-brackets-id' value
     * that matches id, or if id is an array, matches any of the given ids.
     * Should be called by subclass implementations of
     * `updateHighlight()`.
     * @param {string|Array.<string>} value of the 'data-brackets-id' to match,
     * or an array of such.
     */
    highlightDomElement(ids: string | Array<string>): void {
        let selector = "";
        if (!Array.isArray(ids)) {
            ids = [ids];
        }
        _.each(ids, function (id) {
            if (selector !== "") {
                selector += ",";
            }
            selector += "[data-brackets-id='" + id + "']";
        });
        this.highlightRule(selector);
    }

    /**
     * Redraw active highlights.
     */
    redrawHighlights(): void {
        if (this.isHighlightEnabled()) {
            this.protocol.evaluate("_LD.redrawHighlights()");
        }
    }
}

export = LiveDocument;
