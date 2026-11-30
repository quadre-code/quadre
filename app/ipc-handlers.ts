import { BrowserWindow, ipcMain } from "electron";
import * as app from "./appshell/app";
import * as appMenu from "./appshell/app-menu";
import * as utils from "./utils";

const isDev = utils.isDev();

export function registerIpcHandlers(): void {
    // app/appshell/app
    ipcMain.on("app:window:getNodeState", (event) => {
        app.getNodeState((errCode, port) => {
            event.returnValue = [errCode, port];
        });
    });
    ipcMain.on("app:window:getApplicationSupportDirectory", (event) => {
        event.returnValue = app.getApplicationSupportDirectory();
    });
    ipcMain.on("app:window:getExtensionsFolder", (event) => {
        event.returnValue = app.getExtensionsFolder();
    });
    ipcMain.on("app:window:showExtensionsFolder", (event, appURL) => {
        try {
            app.showExtensionsFolder(appURL, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });
    ipcMain.on("app:window:getElapsedMilliseconds", (event) => {
        event.returnValue = app.getElapsedMilliseconds();
    });
    ipcMain.on("app:window:getUserHomeDirectory", (event) => {
        event.returnValue = app.getUserHomeDirectory();
    });
    ipcMain.on("app:window:getUserDocumentsDirectory", (event) => {
        event.returnValue = app.getUserDocumentsDirectory();
    });

    ipcMain.handle("app:window:quit", (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) {
            throw new Error("Window not found for app:menu:quit");
        }

        return new Promise<void>((resolve, reject) => {
            app.quit(win);
            resolve();
        });
    });

    ipcMain.handle("app:window:showDeveloperTools", (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) {
            throw new Error("Window not found for app:menu:showDeveloperTools");
        }

        return new Promise<void>((resolve, reject) => {
            app.showDeveloperTools(win);
            resolve();
        });
    });

    ipcMain.on("app:window:showOSFolder", (event, path) => {
        try {
            app.showOSFolder(path, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:window:getMachineHash", (event) => {
        try {
            app.getMachineHash((err, hash) => {
                event.returnValue = [err, hash];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:window:language", (event) => {
        event.returnValue = app.language;
    });

    // TODO\CHECK

    ipcMain.on("app:window:openLiveBrowser", (event, url, enableRemoteDebugging) => {
        app.openLiveBrowser(url, enableRemoteDebugging, (err, pid) => {
            event.returnValue = [err, pid];
        });
    });

    ipcMain.on("app:window:closeLiveBrowser", (event, pid) => {
        app.closeLiveBrowser((err) => {
            event.returnValue = [err];
        }, pid);
    });

    ipcMain.on("app:window:dragWindow", (event) => {
        app.dragWindow();
    });

    ipcMain.on("app:window:openURLInDefaultBrowser", (event, url) => {
        app.openURLInDefaultBrowser(url, (err) => {
            event.returnValue = [err];
        });
    });

    ipcMain.on("app:window:getSystemDefaultApp", (event, graphicsFileTypes) => {
        app.getSystemDefaultApp(graphicsFileTypes, (err, out) => {
            event.returnValue = [err, out];
        });
    });

    ipcMain.on("app:window:getRemoteDebuggingPort", (event) => {
        app.getRemoteDebuggingPort((err, port) => {
            event.returnValue = [err, port];
        });
    });

    ipcMain.on("app:window:getPendingFilesToOpen", (event) => {
        app.getPendingFilesToOpen((err, filePaths) => {
            event.returnValue = [err, filePaths];
        });
    });

    ipcMain.on("app:window:getDroppedFiles", (event) => {
        app.getDroppedFiles((err, paths) => {
            event.returnValue = [err, paths];
        });
    });

    ipcMain.on("app:window:installCommandLine", (event) => {
        app.installCommandLine((err) => {
            event.returnValue = [err];
        });
    });

    // app/appshell/app-menu
    ipcMain.on("app:menu:NO_ERROR", (event) => {
        event.returnValue = appMenu.NO_ERROR;
    });
    ipcMain.on("app:menu:ERR_NOT_FOUND", (event) => {
        event.returnValue = appMenu.ERR_NOT_FOUND;
    });

    ipcMain.on("app:menu:addMenu", (event, title, id, position, relativeId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:addMenu");
            }

            appMenu.addMenu(win.id, title, id, position, relativeId, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on(
        "app:menu:addMenuItem",
        (event, parentId, title, id, key, displayStr, position, relativeId) => {
            try {
                const win = BrowserWindow.fromWebContents(event.sender);
                if (!win) {
                    throw new Error("Window not found for app:menu:addMenuItem");
                }

                appMenu.addMenuItem(
                    win.id,
                    parentId,
                    title,
                    id,
                    key,
                    displayStr,
                    position,
                    relativeId,
                    (err) => {
                        event.returnValue = [err];
                    }
                );
            } catch (err) {
                event.returnValue = [getSerializedErr(err)];
            }
        }
    );

    ipcMain.on("app:menu:getMenuItemState", (event, commandId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:getMenuItemState");
            }

            appMenu.getMenuItemState(win.id, commandId, (err, enabled, checked) => {
                event.returnValue = [err, enabled, checked];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:getMenuPosition", (event, commandId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:getMenuPosition");
            }

            appMenu.getMenuPosition(win.id, commandId, (err, parentId, position) => {
                event.returnValue = [err, parentId, position];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:getMenuTitle", (event, commandId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:getMenuTitle");
            }

            appMenu.getMenuTitle(win.id, commandId, (err, title) => {
                event.returnValue = [err, title];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:removeMenu", (event, commandId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:removeMenu");
            }

            appMenu.removeMenu(win.id, commandId, (err, deleted) => {
                event.returnValue = [err, deleted];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:removeMenuItem", (event, commandId) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:removeMenuItem");
            }

            appMenu.removeMenuItem(win.id, commandId, (err, deleted) => {
                event.returnValue = [err, deleted];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:setMenuItemShortcut", (event, commandId, shortcut, displayStr) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:setMenuItemShortcut");
            }

            appMenu.setMenuItemShortcut(win.id, commandId, shortcut, displayStr, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:setMenuItemState", (event, commandId, enabled, checked) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:setMenuItemState");
            }

            appMenu.setMenuItemState(win.id, commandId, enabled, checked, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("app:menu:setMenuTitle", (event, commandId, title) => {
        try {
            const win = BrowserWindow.fromWebContents(event.sender);
            if (!win) {
                throw new Error("Window not found for app:menu:setMenuTitle");
            }

            appMenu.setMenuTitle(win.id, commandId, title, (err) => {
                event.returnValue = [err];
            });
        } catch (err) {
            event.returnValue = [getSerializedErr(err)];
        }
    });

    ipcMain.on("isDev", (event) => {
        event.returnValue = isDev;
    });
}

function getSerializedErr(err: unknown): unknown {
    // If err is an Error instance, preserve its message/name/code
    const serializedErr =
        err instanceof Error ? { isError: true, name: err.name, message: err.message } : err;
    return serializedErr;
}
