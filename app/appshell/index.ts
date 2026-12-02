import * as _ from "lodash";
import * as electronRemote from "@electron/remote";
import type { BracketsApp } from "../types";
import { ipcRenderer } from "electron";

const NO_ERROR = ipcRenderer.sendSync("app:menu:NO_ERROR");
const ERR_NOT_FOUND = ipcRenderer.sendSync("app:menu:ERR_NOT_FOUND");

const language = ipcRenderer.sendSync("app:window:language");

const bracketsApp: BracketsApp = {
    // app/appshell/app
    getNodeState: (callback) => {
        const [errCode, port] = ipcRenderer.sendSync("app:window:getNodeState");
        callback(errCode, port);
    },
    getApplicationSupportDirectory: () => {
        const response = ipcRenderer.sendSync("app:window:getApplicationSupportDirectory");
        return response;
    },
    getExtensionsFolder: () => {
        const response = ipcRenderer.sendSync("app:window:getExtensionsFolder");
        return response;
    },
    showExtensionsFolder: (appURL, callback) => {
        const [err] = ipcRenderer.sendSync("app:window:showExtensionsFolder", appURL);
        throwIfError(err);

        callback(err);
    },
    getElapsedMilliseconds: () => {
        const response = ipcRenderer.sendSync("app:window:getElapsedMilliseconds");
        return response;
    },
    getUserHomeDirectory: () => {
        const response = ipcRenderer.sendSync("app:window:getUserHomeDirectory");
        return response;
    },
    getUserDocumentsDirectory: () => {
        const response = ipcRenderer.sendSync("app:window:getUserDocumentsDirectory");
        return response;
    },
    quit: () => {
        ipcRenderer.invoke("app:window:quit");
    },
    showDeveloperTools: () => {
        ipcRenderer.invoke("app:window:showDeveloperTools");
    },
    showOSFolder: (path, callback) => {
        const [err] = ipcRenderer.sendSync("app:window:showOSFolder", path);
        throwIfError(err);

        if (callback) {
            callback(err);
        }
    },
    getMachineHash: (callback) => {
        const [err, hash] = ipcRenderer.sendSync("app:window:getMachineHash");
        throwIfError(err);

        callback(err, hash);
    },
    language: language,

    // TODO\CHECK

    openLiveBrowser: (url, enableRemoteDebugging, callback) => {
        const [err, pid] = ipcRenderer.sendSync(
            "app:window:openLiveBrowser",
            url,
            enableRemoteDebugging
        );
        callback(err, pid);
    },
    closeLiveBrowser: (callback, pid) => {
        const [err] = ipcRenderer.sendSync("app:window:closeLiveBrowser", pid);
        callback(err);
    },
    dragWindow: () => {
        ipcRenderer.sendSync("app:window:dragWindow");
    },
    openURLInDefaultBrowser: (url, callback) => {
        const [err] = ipcRenderer.sendSync("app:window:openURLInDefaultBrowser", url);
        if (callback) {
            callback(err);
        }
    },
    getSystemDefaultApp: (graphicsFileTypes, callback) => {
        const [err, out] = ipcRenderer.sendSync(
            "app:window:getSystemDefaultApp",
            graphicsFileTypes
        );
        callback(err, out);
    },
    getRemoteDebuggingPort: (callback) => {
        // TODO: it crash on startup...
        // const [err, port] = ipcRenderer.sendSync("app:window:getRemoteDebuggingPort");
        // callback(err, port);
    },
    getPendingFilesToOpen: (callback) => {
        const [err, filePaths] = ipcRenderer.sendSync("app:window:getPendingFilesToOpen");
        callback(err, filePaths);
    },
    getDroppedFiles: (callback) => {
        const [err, paths] = ipcRenderer.sendSync("app:window:getDroppedFiles");
        callback(err, paths);
    },
    installCommandLine: (callback) => {
        const [err] = ipcRenderer.sendSync("app:window:installCommandLine");
        callback(err);
    },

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
