/*
 * Copyright (c) 2017 - 2017 Adobe Systems Incorporated. All rights reserved.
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

/**
 * This transport provides a WebSocket connection between Brackets and a live browser preview.
 * This is just a thin wrapper around the Node extension (WebSocketTransportDomain) that actually
 * provides the WebSocket server and handles the communication. We also rely on an injected script in
 * the browser for the other end of the transport.
 */

/// <amd-dependency path="module" name="module"/>

import * as FileUtils from "file/FileUtils";
import NodeDomain = require("utils/NodeDomain");
import * as EditorManager from "editor/EditorManager";
import * as HTMLInstrumentation from "language/HTMLInstrumentation";

// The node extension that actually provides the WebSocket server.

const domainPath = FileUtils.getNativeBracketsDirectoryPath() + "/" + FileUtils.getNativeModuleDirectoryPath(module) + "/node/WebSocketTransportDomain";

const WebSocketTransportDomain = new NodeDomain("webSocketTransport", domainPath);

// Events

WebSocketTransportDomain.on("message", function (obj, message) {
    console.log("WebSocketTransport - event - message" + " - " + message);
    const editor = EditorManager.getActiveEditor()!;
    const position = HTMLInstrumentation.getPositionFromTagId(editor, parseInt(message, 10) as unknown as string);
    if (position) {
        editor.setCursorPos(position.line, position.ch, true);
    }
});

export function createWebSocketServer(port): void {
    WebSocketTransportDomain.exec("start", parseInt(port, 10));
}

export function closeWebSocketServer(): void {
    WebSocketTransportDomain.exec("close");
}
