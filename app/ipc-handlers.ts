import { BrowserWindow, ipcMain } from "electron";
import * as appMenu from "./appshell/app-menu";
import * as utils from "./utils";

const isDev = utils.isDev();

export function registerIpcHandlers(): void {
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
