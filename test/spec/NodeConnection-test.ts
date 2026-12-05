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

// Windows sockets are slow to realize they've disconnected (or failed
// to connect), so the unit tests that rely on checking disconnect/reconnect
// need a long timeout. To make sure that unit tests run as fast as
// possible, we should make sure that any waitsFor functions that use this
// timeout are expected to succeed in waiting (i.e. return "true" as fast
// as possible).
const CONNECTION_TIMEOUT      = 30000;  // 30 seconds
const RESTART_SERVER_DELAY    = 5000;  // five seconds

import NodeConnection = require("utils/NodeConnection");
import * as SpecRunnerUtils from "spec/SpecRunnerUtils";

const testPath = SpecRunnerUtils.getTestPath("/spec/NodeConnection-test-files");

interface NodeConnectionTestDomain {
    reverse: (s: string) => JQueryPromise<string>;
    reverseAsync: (s: string) => JQueryPromise<string>;
    reverseAsyncWithProgress: (s: string) => JQueryPromise<string>;

    emitEventOne: () => void;
    raiseException: (e: string) => JQueryPromise<void>
}

interface NodeConnectionBinaryTestDomain {
    getBufferSync: () => JQueryPromise<ArrayBuffer>;
    getBufferAsync: () => JQueryPromise<ArrayBuffer>;
}

describe("Node Connection", function (this: jasmine.Spec) {

    this.category = "livepreview";

    let _connectionsToAutoDisconnect: Array<NodeConnection>;

    function createConnection(): NodeConnection {
        const connection = new NodeConnection();
        _connectionsToAutoDisconnect.push(connection);
        return connection;
    }

    function runConnectAndWait(connection: NodeConnection, autoReconnect: boolean): void {
        let connectDeferred: JQueryPromise<void> | null = null;
        runs(function () {
            connectDeferred = connection.connect(autoReconnect);
        });
        waitsFor(
            function (): boolean {
                return !!connectDeferred &&
                    connectDeferred.state() === "resolved" &&
                    connection.connected();
            },
            "The NodeConnection should connect",
            CONNECTION_TIMEOUT
        );
    }

    function waitThenRunRestartServer(connection: NodeConnection): void {
        waits(RESTART_SERVER_DELAY);
        runs(function () {
            connection.domains.base.restartNode();
        });
    }

    function runLoadDomainsAndWait(connection: NodeConnection, filenames: Array<string>, autoReload: boolean): void {
        let loadDeferred: JQueryPromise<void> | null = null;
        runs(function () {
            const fullPaths: Array<string> = [];
            filenames.forEach(function (filename) {
                fullPaths.push(testPath + "/" + filename);
            });
            if (connection && connection.connected()) {
                loadDeferred = connection.loadDomains(
                    fullPaths,
                    autoReload
                );
            }
        });
        waitsFor(
            function (): boolean {
                return !!loadDeferred && loadDeferred.state() === "resolved";
            },
            "The load should complete",
            CONNECTION_TIMEOUT
        );
    }

    beforeEach(function () {
        _connectionsToAutoDisconnect = [];
    });

    afterEach(function () {
        _connectionsToAutoDisconnect.forEach(function (c) {
            c.off("close");
            c.disconnect();
        });
    });

    it("should not crash when attempting to load malformed domains",
        function () {
            const connection = createConnection();
            let loadDeferred: JQueryPromise<void> | null = null;
            let port: number | null = -1;
            runConnectAndWait(connection, false);
            runs(
                function () {
                    port = connection._port;
                    expect(connection.connected()).toBe(true);
                    expect(port).toBeGreaterThan(0);
                    const path = testPath + "/TestCommandsError";
                    loadDeferred = connection.loadDomains(path, false);
                }
            );
            waitsFor(
                function (): boolean {
                    return !!loadDeferred && loadDeferred.state() !== "pending";
                },
                "waiting loadDeferred",
                CONNECTION_TIMEOUT
            );
            runs(
                function () {
                    expect(loadDeferred!.state() === "rejected").toBe(true);
                    expect(connection.connected()).toBe(true);
                    expect(connection._port).toBe(port);
                }
            );
        });

    it("should execute synchronous commands", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<string> | null = null;
        let result: string | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsOne"], false);
        runs(function () {
            commandDeferred = (connection.domains.test as NodeConnectionTestDomain).reverse("asdf");
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function (): boolean {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(result).toBe("fdsa");
        });
    });

    it("should execute asynchronous commands", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<string> | null = null;
        let result: string | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsTwo"], false);
        runs(function () {
            commandDeferred = (connection.domains.test as NodeConnectionTestDomain).reverseAsync("asdf");
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function (): boolean {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(result).toBe("fdsa");
        });
    });

    it("should receive progress events from asynchronous commands", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<string> | null = null;
        let result: string | null = null;
        let progressMessage = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsTwo"], false);
        runs(function () {
            commandDeferred = (connection.domains.test as NodeConnectionTestDomain).reverseAsyncWithProgress("asdf");
            commandDeferred.progress(function (message) {
                progressMessage = message;
            });
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function (): boolean {
                return !!commandDeferred && progressMessage !== null;
            },
            "waiting commandDeferred and progressMessage",
            CONNECTION_TIMEOUT
        );
        waitsFor(
            function (): boolean {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(progressMessage).toBe("progress");
            expect(result).toBe("fdsa");
        });
    });

    it("should receive events", function () {
        const connection = createConnection();
        const spy = jasmine.createSpy("events");
        connection.one(
            "test:eventOne",
            spy
        );
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsOne"], false);
        runs(function () {
            (connection.domains.test as NodeConnectionTestDomain).emitEventOne();
        });
        waitsFor(
            function () {
                return spy.calls.length === 1;
            },
            "wating for spy",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(spy.calls[0].args[0].type).toBe("test:eventOne"); // event.type
            expect(spy.calls[0].args[1]).toBe("foo"); // argOne
            expect(spy.calls[0].args[2]).toBe("bar"); // argTwo
        });
    });

    it("should parse domain event specifications", function () {
        const connection = createConnection();
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsOne"], false);
        runs(function () {
            expect(connection.domainEvents.test.eventOne.length).toBe(2);
            expect(connection.domainEvents.test.eventOne[0].name).toBe("argOne");
            expect(connection.domainEvents.test.eventOne[0].type).toBe("string");
            expect(connection.domainEvents.test.eventOne[1].name).toBe("argTwo");
            expect(connection.domainEvents.test.eventOne[1].type).toBe("string");
            expect(connection.domainEvents.test.eventTwo.length).toBe(2);
            expect(connection.domainEvents.test.eventTwo[0].name).toBe("argOne");
            expect(connection.domainEvents.test.eventTwo[0].type).toBe("boolean");
            expect(connection.domainEvents.test.eventTwo[1].name).toBe("argTwo");
            expect(connection.domainEvents.test.eventTwo[1].type).toBe("boolean");
        });
    });

    it("should receive command errors and continue to run", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<void | string> | null = null;
        let result: string | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsOne"], false);
        runs(function () {
            commandDeferred =
                (connection.domains.test as NodeConnectionTestDomain).raiseException("qwerty");
            commandDeferred.fail(function (message, stack) {
                result = message;
            });
        });
        waitsFor(
            function (): boolean {
                return !!commandDeferred &&
                    commandDeferred.state() === "rejected" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(result).toBe("qwerty");
            expect(connection.connected()).toBe(true);

            commandDeferred = null;
            result = null;
            commandDeferred = (connection.domains.test as NodeConnectionTestDomain).reverse("asdf");
            commandDeferred.done(function (response) {
                result = response as string;
            });
        });
        waitsFor(
            function () {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(result).toBe("fdsa");
        });

    });

    it("should be robust to malformed messages", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<string> | null = null;
        let result: string | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["TestCommandsOne"], false);
        runs(function () {
            connection._ws!.send("EXPECTED ERROR FROM UNIT TEST");
            commandDeferred = (connection.domains.test as NodeConnectionTestDomain).reverse("asdf");
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function () {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(result).toBe("fdsa");
        });
    });

    it("should restart and automatically reconnect/reload", function () {
        const connectionOne = createConnection();
        const connectionTwo = createConnection();
        let portOne: number | null = -1;
        let portTwo: number | null = -1;

        runConnectAndWait(connectionOne, true);
        runs(function () {
            portOne = connectionOne._port;
        });
        waitThenRunRestartServer(connectionOne);
        waitsFor(
            function () {
                return connectionOne.connected() &&
                    connectionOne._port! > 0 &&
                    connectionOne._port !== portOne;
            },
            "autoReconnect should reconnect to a different port",
            CONNECTION_TIMEOUT
        );
        runConnectAndWait(connectionTwo, false);
        runs(function () {
            portOne = connectionOne._port;
            portTwo = connectionTwo._port;
            expect(portOne).toBeGreaterThan(0);
            expect(portTwo).toBeGreaterThan(0);
            expect(portOne).toBe(portTwo);
            expect(connectionOne.domains.test).toBeFalsy();
        });
        runLoadDomainsAndWait(connectionOne, ["TestCommandsOne"], true);
        runs(function () {
            expect(connectionOne.domains.test).toBeTruthy();
            expect((connectionOne.domains.test as NodeConnectionTestDomain).reverse).toBeTruthy();
            expect((connectionOne.domains.test as NodeConnectionTestDomain).reverseAsync).toBeFalsy();
        });
        waitsFor(
            function (): boolean {
                return !!connectionTwo.domains.test &&
                    !!(connectionTwo.domains.test as NodeConnectionTestDomain).reverse;
            },
            "test domain should be defined in other connections",
            CONNECTION_TIMEOUT
        );
        runLoadDomainsAndWait(connectionOne, ["TestCommandsTwo"], false);
        runs(function () {
            expect((connectionOne.domains.test as NodeConnectionTestDomain).reverseAsync).toBeTruthy();
        });
        waitsFor(
            function () {
                return !!connectionTwo.domains.test &&
                    !!(connectionTwo.domains.test as NodeConnectionTestDomain).reverseAsync;
            },
            "additional test commands should be defined in all connections",
            CONNECTION_TIMEOUT
        );

        let reconnectResolved = false;
        let closeHandlerCalled = false;
        connectionOne.on("close", function (e, reconnectPromise) {
            closeHandlerCalled = true;
            reconnectPromise.then(function () {
                reconnectResolved = true;
            });
        });

        waitThenRunRestartServer(connectionOne);
        waitsFor(
            function () {
                return connectionOne.connected() &&
                    connectionOne._port! > 0 &&
                    connectionOne._port !== portOne;
            },
            "should reconnect to a different port the second time",
            CONNECTION_TIMEOUT
        );
        waitsFor(
            function () {
                return !connectionTwo.connected();
            },
            "Non-autoReconnect connection should disconnect",
            CONNECTION_TIMEOUT
        );
        waitsFor(
            function () {
                return !!connectionOne.domains.test &&
                    !!(connectionOne.domains.test as NodeConnectionTestDomain).reverse;
            },
            "test.reverse command should be re-registered",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            expect(closeHandlerCalled).toBe(true);
            expect(reconnectResolved).toBe(true);
            expect((connectionOne.domains.test as NodeConnectionTestDomain).reverseAsync).toBeFalsy();
        });

    });

    it("should receive synchronous binary command responses", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<ArrayBuffer> | null = null;
        let result: ArrayBuffer | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["BinaryTestCommands"], false);
        runs(function () {
            commandDeferred = (connection.domains.binaryTest as NodeConnectionBinaryTestDomain).getBufferSync();
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function () {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            const view = new DataView(result as ArrayBufferLike);

            expect(result instanceof ArrayBuffer).toBe(true);
            expect(result!.byteLength).toBe(18);
            expect(view.getUint8(0)).toBe(1);
            expect(view.getUint32(1)).toBe(4294967295);
            expect(view.getFloat32(5, false)).toBe(3.141592025756836);
            expect(view.getFloat64(9, true)).toBe(1.7976931348623157e+308);
            expect(view.getInt8(17)).toBe(-128);
        });
    });

    it("should receive asynchronous binary command response", function () {
        const connection = createConnection();
        let commandDeferred: JQueryPromise<ArrayBuffer> | null = null;
        let result: ArrayBuffer | null = null;
        runConnectAndWait(connection, false);
        runLoadDomainsAndWait(connection, ["BinaryTestCommands"], false);
        runs(function () {
            commandDeferred = (connection.domains.binaryTest as NodeConnectionBinaryTestDomain).getBufferAsync();
            commandDeferred.done(function (response) {
                result = response!;
            });
        });
        waitsFor(
            function () {
                return !!commandDeferred &&
                    commandDeferred.state() === "resolved" &&
                    !!result;
            },
            "waiting for commandDeferred and result",
            CONNECTION_TIMEOUT
        );
        runs(function () {
            const view = new DataView(result as ArrayBufferLike);

            expect(result instanceof ArrayBuffer).toBe(true);
            expect(result!.byteLength).toBe(18);
            expect(view.getUint8(0)).toBe(1);
            expect(view.getUint32(1)).toBe(4294967295);
            expect(view.getFloat32(5, false)).toBe(3.141592025756836);
            expect(view.getFloat64(9, true)).toBe(1.7976931348623157e+308);
            expect(view.getInt8(17)).toBe(-128);
        });
    });
});
