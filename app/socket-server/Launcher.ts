import { errToString, getLogger } from "../utils";
import * as shellState from "../shell-state";
import * as Server from "./Server";

export function restart(): void {
    Server.stop(function () {
        // Do nothing.
    });
    launch();
}

export function launch(): void {
    const socketServerLog = getLogger("socket-server");
    Server.start(function (err: Error, port: number) {
        if (err) {
            shellState.set("socketServer.state", "ERR_NODE_FAILED");
            socketServerLog.error("failed to start: " + errToString(err));
        } else {
            shellState.set("socketServer.state", "NO_ERROR");
            shellState.set("socketServer.port", port);
            socketServerLog.info("started on port " + port);
        }
    });
}
