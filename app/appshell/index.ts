import * as _ from "lodash";
import * as electronRemote from "@electron/remote";
import type { BracketsApp } from "../types";
import { ipcRenderer } from "electron";

const app = require("./app");

const NO_ERROR = ipcRenderer.sendSync("app:menu:NO_ERROR");
const ERR_NOT_FOUND = ipcRenderer.sendSync("app:menu:ERR_NOT_FOUND");

const bracketsApp: BracketsApp = {
    // app/appshell/app
    getNodeState: app.getNodeState,
    getApplicationSupportDirectory: app.getApplicationSupportDirectory,
    getExtensionsFolder: app.getExtensionsFolder,
    showExtensionsFolder: app.showExtensionsFolder,
    getElapsedMilliseconds: app.getElapsedMilliseconds,
    getUserHomeDirectory: app.getUserHomeDirectory,
    getUserDocumentsDirectory: app.getUserDocumentsDirectory,
    quit: app.quit,
    showDeveloperTools: app.showDeveloperTools,
    showOSFolder: app.showOSFolder,
    getMachineHash: app.getMachineHash,
    language: app.language,

    // TODO\CHECK
    openLiveBrowser: app.openLiveBrowser,
    closeLiveBrowser: app.closeLiveBrowser,
    dragWindow: app.dragWindow,
    openURLInDefaultBrowser: app.openURLInDefaultBrowser,
    getSystemDefaultApp: app.getSystemDefaultApp,
    getRemoteDebuggingPort: app.getRemoteDebuggingPort,
    getPendingFilesToOpen: app.getPendingFilesToOpen,
    getDroppedFiles: app.getDroppedFiles,
    installCommandLine: app.installCommandLine,

    // main
    restart: (url: string) => {
        ipcRenderer.invoke("restart", url);
    },

    // app/appshell/app-menu
    NO_ERROR: NO_ERROR,
    ERR_NOT_FOUND: ERR_NOT_FOUND,

    addMenu: (title, id, position, relativeId, callback) => {
        const [err] = ipcRenderer.sendSync("app:menu:addMenu", title, id, position, relativeId);
        throwIfError(err);

        callback(err);
    },
    addMenuItem: (parentId, title, id, key, displayStr, position, relativeId, callback) => {
        const [err] = ipcRenderer.sendSync(
            "app:menu:addMenuItem",
            parentId,
            title,
            id,
            key,
            displayStr,
            position,
            relativeId
        );
        throwIfError(err);

        callback(err);
    },
    getMenuItemState: (commandId, callback) => {
        const [err, enabled, checked] = ipcRenderer.sendSync(
            "app:menu:getMenuItemState",
            commandId
        );
        throwIfError(err);

        callback(err, enabled, checked);
    },
    getMenuPosition: (commandId, callback) => {
        const [err, parentId, position] = ipcRenderer.sendSync(
            "app:menu:getMenuPosition",
            commandId
        );
        throwIfError(err);

        callback(err, parentId, position);
    },
    getMenuTitle: (commandId, callback) => {
        const [err, title] = ipcRenderer.sendSync("app:menu:getMenuTitle", commandId);
        throwIfError(err);

        callback(err, title);
    },
    removeMenu: (commandId, callback) => {
        const [err, deleted] = ipcRenderer.sendSync("app:menu:removeMenu", commandId);
        throwIfError(err);

        callback(err, deleted);
    },
    removeMenuItem: (commandId, callback) => {
        const [err, deleted] = ipcRenderer.sendSync("app:menu:removeMenuItem", commandId);
        throwIfError(err);

        callback(err, deleted);
    },
    setMenuItemShortcut: (commandId, shortcut, displayStr, callback) => {
        const [err] = ipcRenderer.sendSync(
            "app:menu:setMenuItemShortcut",
            commandId,
            shortcut,
            displayStr
        );
        throwIfError(err);

        callback(err);
    },
    setMenuItemState: (commandId, enabled, checked, callback) => {
        const [err] = ipcRenderer.sendSync(
            "app:menu:setMenuItemState",
            commandId,
            enabled,
            checked
        );
        throwIfError(err);

        callback(err);
    },
    setMenuTitle: (commandId, title, callback) => {
        const [err] = ipcRenderer.sendSync("app:menu:setMenuTitle", commandId, title);
        throwIfError(err);

        callback(err);
    },
};

function throwIfError(err: any): void {
    if (err && typeof err === "object" && err.isError) {
        let actualErr = err;
        actualErr = new Error(err.message);
        actualErr.name = err.name;
        throw actualErr;
    }
}

const fs = _.extend({}, require("fs-extra"), require("./fs-additions"));
const shell = electronRemote.require(__dirname + "/shell");

// prevent using this alias, rather use .remove
delete fs.delete;

// make sure extensions folder exists
fs.ensureDir(bracketsApp.getExtensionsFolder());

const isDev = ipcRenderer.sendSync("isDev");

// this needs to be node-require style export
module.exports = { app: bracketsApp, fs, shell, inElectron: true, windowGoingAway: false, isDev };
