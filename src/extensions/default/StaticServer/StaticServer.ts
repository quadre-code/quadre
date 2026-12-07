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

import type { ServerConfig } from "LiveDevelopment/Servers/BaseServer";
import type LiveDocument = require("LiveDevelopment/MultiBrowserImpl/documents/LiveDocument");
import type NodeDomain = require("utils/NodeDomain");

interface StaticServerConfig extends ServerConfig {
    nodeDomain: NodeDomain;
}

const BaseServer           = brackets.getModule("LiveDevelopment/Servers/BaseServer").BaseServer;
const LiveDevelopmentUtils = brackets.getModule("LiveDevelopment/LiveDevelopmentUtils");
const PreferencesManager   = brackets.getModule("preferences/PreferencesManager");
const Strings              = brackets.getModule("strings");


/**
 * @private
 *
 * Preferences manager for this extension
 */
const _prefs = PreferencesManager.getExtensionPrefs("staticserver");

_prefs.definePreference("port", "number", 0, {
    description: Strings.DESCRIPTION_STATIC_SERVER_PORT
});

/**
 * @constructor
 * @extends {BaseServer}
 * Live preview server that uses a built-in HTTP server to serve static
 * and instrumented files.
 *
 * @param {!{baseUrl: string, root: string, pathResolver: function(string), nodeDomain: NodeDomain}} config
 *    Configuration parameters for this server:
 *        baseUrl        - Optional base URL (populated by the current project)
 *        pathResolver   - Function to covert absolute native paths to project relative paths
 *        root           - Native path to the project root (and base URL)
 *        nodeDomain     - An initialized NodeDomain
 */
class StaticServer extends BaseServer {
    _nodeDomain: NodeDomain;

    constructor(config: StaticServerConfig) {
        super(config);

        this._nodeDomain = config.nodeDomain;
        this._onRequestFilter = this._onRequestFilter.bind(this);
    }

    /**
     * Determines whether we can serve local file.
     * @param {string} localPath A local path to file being served.
     * @return {boolean} true for yes, otherwise false.
     */
    override canServe(localPath: string): boolean {
        if (!this._nodeDomain.ready()) {
            return false;
        }

        // If we can't transform the local path to a project relative path,
        // the path cannot be served
        if (localPath === this._pathResolver(localPath)) {
            return false;
        }

        // Url ending in "/" implies default file, which is usually index.html.
        // Return true to indicate that we can serve it.
        if (localPath.match(/\/$/)) {
            return true;
        }

        // FUTURE: do a MIME Type lookup on file extension
        return LiveDevelopmentUtils.isStaticHtmlFileExt(localPath);
    }

    /**
     * @private
     * Update the list of paths that fire "request" events
     * @return {jQuery.Promise} Resolved by the StaticServer domain when the message is acknowledged.
     */
    _updateRequestFilterPaths() {
        const paths = Object.keys(this._liveDocuments);

        return this._nodeDomain.exec("setRequestFilterPaths", this._root, paths);
    }

    /**
     * Gets the server details from the StaticServerDomain in node.
     * The domain itself handles starting a server if necessary (when
     * the staticServer.getServer command is called).
     *
     * @return {jQuery.Promise} A promise that resolves/rejects when
     *     the server is ready/failed.
     */
    readyToServe() {
        const self = this;
        const deferred = $.Deferred();

        function sanitizePort(port) {
            port = parseInt(port, 10);
            port = (port && !isNaN(port) && port > 0 && port < 65536) ? port : 0;
            return port;
        }

        function onSuccess(address) {
            self._baseUrl = "http://" + address.address + ":" + address.port + "/";
            deferred.resolve();
        }

        function onFailure() {
            self._baseUrl = "";
            deferred.resolve();
        }

        const port = sanitizePort(_prefs.get("port"));

        this._nodeDomain.exec("getServer", self._root, port)
            // @ts-expect-error
            .done(function (address) {

                // If the port returned wasn't what was requested, then the preference has
                // changed. Close the current server, and open a new one with the new port.
                if (address.port !== port && port > 0) {
                    return self._nodeDomain.exec("closeServer", self._root)
                        .done(function () {
                            return self._nodeDomain.exec("getServer", self._root, port)
                                .done(onSuccess)
                                .fail(onFailure);
                        })
                        .fail(onFailure);
                }

                onSuccess(address);
            })
            .fail(onFailure);

        return deferred.promise();
    }

    /**
     * See BaseServer#add. StaticServer ignores documents that do not have
     * a setInstrumentationEnabled method. Updates request filters.
     */
    override add(liveDocument: LiveDocument) {
        if (liveDocument.setInstrumentationEnabled) {
            // enable instrumentation
            liveDocument.setInstrumentationEnabled(true);
        }

        super.add(liveDocument)

        // update the paths to watch
        this._updateRequestFilterPaths();
    }

    /**
     * See BaseServer#remove. Updates request filters.
     */
    override remove(liveDocument: LiveDocument) {
        super.remove(liveDocument)

        this._updateRequestFilterPaths();
    }

    /**
     * See BaseServer#clear. Updates request filters.
     */
    override clear() {
        super.clear();

        this._updateRequestFilterPaths();
    }

    /**
     * @private
     * Send HTTP response data back to the StaticServerSomain
     */
    _send(location, response) {
        this._nodeDomain.exec("writeFilteredResponse", location.root, location.pathname, response);
    }

    /**
     * @private
     * Event handler for StaticServerDomain requestFilter event
     * @param {jQuery.Event} event
     * @param {{hostname: string, pathname: string, port: number, root: string, id: number}} request
     */
    _onRequestFilter(event, request) {
        const key             = request.location.pathname;
        const liveDocument    = this._liveDocuments[key];
        let response;

        // send instrumented response or null to fallback to static file
        if (liveDocument && liveDocument.getResponseData) {
            response = liveDocument.getResponseData();
        } else {
            response = {};  // let server fall back on loading file off disk
        }
        response.id = request.id;

        this._send(request.location, response);
    }

    /**
     * See BaseServer#start. Starts listenting to StaticServerDomain events.
     */
    override start() {
        this._nodeDomain.on("requestFilter", this._onRequestFilter);
    }

    /**
     * See BaseServer#stop. Remove event handlers from StaticServerDomain.
     */
    override stop() {
        this._nodeDomain.off("requestFilter", this._onRequestFilter);
    }
}

export = StaticServer;
