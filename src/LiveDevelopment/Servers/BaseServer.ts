/*
 * Copyright (c) 2013 - 2017 Adobe Systems Incorporated. All rights reserved.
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

import type { Document } from "document/Document";
import type LiveDocument = require("LiveDevelopment/MultiBrowserImpl/documents/LiveDocument");
import type LiveCSSDocument = require("LiveDevelopment/MultiBrowserImpl/documents/LiveCSSDocument");

export interface ServerConfig {
    baseUrl?: string;
    root: string;
    pathResolver: (path: string) => string
}

type LiveDocumentMap = Record<string, LiveDocument>

export interface DocumentLiveDevelopment extends Document {
    extension?: string;
    url?: string
    root?: { url: string }
}

/**
 * Base class for live preview servers
 *
 * Configuration parameters for this server:
 * - baseUrl      - Optional base URL (populated by the current project)
 * - pathResolver - Function to covert absolute native paths to project relative paths
 * - root         - Native path to the project root (and base URL)
 *
 * @constructor
 * @param {!{baseUrl: string, root: string, pathResolver: function(string): string}} config
 */
export class BaseServer {

    _baseUrl: string;
    _root: string
    _pathResolver: (path: string) => string
    _liveDocuments: LiveDocumentMap

    constructor(config: ServerConfig) {
        this._baseUrl       = config.baseUrl ?? "";
        this._root          = config.root;          // ProjectManager.getProjectRoot().fullPath
        this._pathResolver  = config.pathResolver;  // ProjectManager.makeProjectRelativeIfPossible(doc.file.fullPath)
        this._liveDocuments = {};
    }

    /**
     * Returns a base url for current project.
     *
     * @return {string}
     * Base url for current project.
     */
    getBaseUrl(): string {
        return this._baseUrl;
    }

    /**
     * @private
     * Augments the given Brackets document with information that's useful for live development
     * @param {Object} liveDocument
     */
    _setDocInfo(liveDocument: LiveDocument): void {
        const doc: DocumentLiveDevelopment = liveDocument.doc;

        // FUTURE: some of these things should just be moved into core Document; others should
        // be in a LiveDevelopment-specific object attached to the doc.
        const matches = /^(.*\/)(.+\.([^.]+))$/.exec(doc.file.fullPath);
        if (!matches) {
            return;
        }

        doc.extension = matches[3];

        const parentUrl = this.pathToUrl(matches[1]);
        doc.url = parentUrl + encodeURI(matches[2]);

        // the root represents the document that should be displayed in the browser
        // for live development (the file for HTML files)
        // TODO: Issue #2033 Improve how default page is determined
        doc.root = { url: doc.url };

        // TODO: Better workflow of liveDocument.doc.url assignment
        // Force sync the browser after a URL is assigned
        if (doc.isDirty && (liveDocument as LiveCSSDocument)._updateBrowser) {
            (liveDocument as LiveCSSDocument)._updateBrowser();
        }
    }

    /**
     * Returns a URL for a given path
     * @param {string} path Absolute path to covert to a URL
     * @return {?string} Converts a path within the project root to a URL.
     *  Returns null if the path is not a descendant of the project root.
     */
    pathToUrl(path: string): string | null {
        const baseUrl         = this.getBaseUrl();
        const relativePath    = this._pathResolver(path);

        // See if base url has been specified and path is within project
        if (relativePath !== path) {
            // Map to server url. Base url is already encoded, so don't encode again.
            const encodedDocPath = encodeURI(path);
            const encodedProjectPath = encodeURI(this._root);

            return encodedDocPath.replace(encodedProjectPath, baseUrl);
        }

        return null;
    }

    /**
     * Convert a URL to a local full file path
     * @param {string} url
     * @return {?string} The absolute path for given URL or null if the path is
     *  not a descendant of the project.
     */
    urlToPath(url: string): string | null {
        const baseUrl = this.getBaseUrl();

        if (baseUrl !== "" && url.indexOf(baseUrl) === 0) {
            // Use base url to translate to local file path.
            // Need to use encoded project path because it's decoded below.
            const path = url.replace(baseUrl, encodeURI(this._root));

            return decodeURI(path);
        }

        return null;
    }

    /**
     * Called by LiveDevelopment before to prepare the server before navigating
     * to the project's base URL. The provider returns a jQuery promise.
     * The Live Development launch process waits until the promise
     * is resolved or rejected. If the promise is rejected, an error window
     * is shown and Live Development does not start..
     *
     * @return {jQuery.Promise} Promise that may be asynchronously resolved
     *  when the server is ready to handle HTTP requests.
     */
    readyToServe(): JQueryPromise<unknown> {
        // Base implementation always resolves
        return $.Deferred().resolve().promise();
    }

    /**
     * Determines if this server can serve local file. LiveDevServerManager
     * calls this method when determining if a server can serve a file.
     * @param {string} localPath A local path to file being served.
     * @return {boolean} true When the file can be served, otherwise false.
     */
    canServe(localPath: string): boolean {
        return true;
    }

    _documentKey(absolutePath: string): string {
        return "/" + encodeURI(this._pathResolver(absolutePath));
    }

    /**
     * Adds a live document to server
     * @param {Object} liveDocument
     */
    add(liveDocument: LiveDocument): void {
        if (!liveDocument) {
            return;
        }

        // use the project relative path as a key to lookup requests
        const key = this._documentKey(liveDocument.doc.file.fullPath);

        this._setDocInfo(liveDocument);
        this._liveDocuments[key] = liveDocument;
    }

    /**
     * Removes a live document from the server
     * @param {Object} liveDocument
     */
    remove(liveDocument: LiveDocument): void {
        if (!liveDocument) {
            return;
        }

        const key = this._documentKey(liveDocument.doc.file.fullPath);

        if (this._liveDocuments[key]) {
            delete this._liveDocuments[key];
        }
    }

    /**
     * Lookup a live document using it's full path key
     * @param {string} path Absolute path to covert to a URL
     * @param {?Object} liveDocument Returns a live document or undefined if a
     *     document does not exist for the path.
     */
    get(path: string): LiveDocument {
        return this._liveDocuments[this._documentKey(path)];
    }

    /**
     * Clears all live documents currently attached to the server
     */
    clear(): void {
        this._liveDocuments = {};
    }

    /**
     * Start the server
     */
    start(): void {
        // do nothing
    }

    /**
     * Stop the server
     */
    stop(): void {
        // do nothing
    }
}
