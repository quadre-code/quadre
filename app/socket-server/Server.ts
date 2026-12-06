import * as http from "http";
import { DomainManager, ConnectionManager } from "./domain-manager";
import { getLogger } from "../utils";
import { Server as WebSocketServer } from "ws";
import * as portscanner from "portscanner";

const log = getLogger("socket-server");

let startPort = 8123;
const LAST_LIMIT_PORT = startPort + 1000;
let httpServer: http.Server | null = null;
let httpPort: number = 0;
let wsServer: WebSocketServer | null = null;

function initPort(): Promise<void> {
    return new Promise<void>(function (resolve, reject) {
        portscanner.findAPortNotInUse(
            startPort,
            LAST_LIMIT_PORT,
            "127.0.0.1",
            function (err: Error, port: number) {
                if (err) {
                    return reject(err);
                }
                httpPort = port;
                resolve();
            }
        );

        startPort++;
    });
}

function initHttp(): Promise<http.Server> {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            if (req.method === "GET" && req.url && req.url.indexOf("/api") === 0) {
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify(DomainManager.getDomainDescriptions(), null, 4));
                return;
            }
            log.info("received unhandled http request for " + req.url);
            res.writeHead(404, {
                "Content-Type": "text/plain",
            });
            res.end("Brackets-Shell Server");
        });
        server.on("error", function (err: Error) {
            log.error(err.name + ": " + err.message);
        });
        server.listen(httpPort, function () {
            httpServer = server;
            resolve(server);
        });
    });
}

function initWebsockets(_httpServer: http.Server): void {
    wsServer = new WebSocketServer({
        server: _httpServer,
    });
    wsServer.on("error", function (err) {
        log.error("wsServer error: " + err);
    });
    wsServer.on("connection", ConnectionManager.createConnection);
}

export function start(callback: (err: Error | null, res?: any) => void): void {
    DomainManager.reset();

    initPort()
        .then(() => initHttp())
        .then((_httpServer) => initWebsockets(_httpServer))
        .then(() => DomainManager.loadDomainModulesFromPaths(["./BaseDomain"]))
        .then(() => callback(null, httpPort))
        .catch((err) => callback(err));
}

export function stop(callback: (err: Error, res?: any) => void): void {
    if (wsServer) {
        wsServer.close();
        wsServer = null;
    } else {
        log.warn("wsServer not running but stop has been called!");
    }

    if (httpServer) {
        httpServer.close();
        httpServer = null;
    } else {
        log.warn("httpServer not running but stop has been called!");
    }

    ConnectionManager.closeAllConnections();

    process.nextTick(callback);
}
