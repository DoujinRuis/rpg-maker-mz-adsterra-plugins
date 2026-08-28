/*:
 * @target MZ
 * @plugindesc スイッチONでポップアンダーの配信プログラムを読み込みます。広告表示は1回とは限りません。
 * @author あなた
 *
 * @param ShowSwitchId
 * @text 表示スイッチ番号
 * @type number
 * @min 1
 * @default 2
 * @desc OFFからONになると配信プログラムを読み込みます。OFFで停止する機能はありません。
 *
 * @help
 * このプラグインは、RPGツクールMZのゲームでAdsterraのポップアンダー広告を
 * 配信プログラムをスイッチで読み込むものです。
 *
 * 使用方法：
 * 1. Adsterraのポップアンダー用スクリプトが内部に埋め込まれています。
 * 2. 指定したスイッチをOFFからONにすると配信プログラムを読み込みます。
 * 3. 読み込み成功後は同じページ内でOFF→ONを繰り返しても再読み込みしません。
 *
 * 読み込み1回は、広告の表示を1回に制限する意味ではありません。
 * その後のクリック等で広告のタブやウィンドウが開く場合があります。
 * 表示回数・間隔・位置・大きさは、このプラグインで指定できません。
 * OFFにしても起動済みの配信は停止せず、開いた広告タブも閉じません。
 * タイトルへ戻るだけでも配信プログラムは残ります。
 */

(() => {
    "use strict";

    const pluginName = "AdsterraPopunder";
    const parameters = Object.assign(
        {},
        PluginManager.parameters(pluginName),
        PluginManager.parameters(`walletWork/webAdPlugin/${pluginName}`),
        PluginManager.parameters(`webAdPlugin/${pluginName}`)
    );
    const showSwitchId = Number(parameters["ShowSwitchId"] || 2);
    let lastSwitchState = false;
    let scriptInserted = false;

    const walletWorkUrl = path => {
        if (window.location.protocol === "file:") {
            return new URL(`../../walletWork/${path}`, window.location.href).href;
        }
        const basePath = window.location.pathname.startsWith("/test/")
            ? "/test/walletWork/"
            : "/walletWork/";
        return new URL(`${basePath}${path}`, window.location.origin).href;
    };

    const sendAdLog = async () => {
        try {
            const response = await fetch(walletWorkUrl("ads/ad_log.php"), {
                method: "POST",
                credentials: "include",
                body: new URLSearchParams({ event_type: "ad_popunder" })
            });
            if (!response.ok) {
                console.warn(`[${pluginName}] 広告ログの送信に失敗しました。`, response.status);
            }
        } catch (error) {
            console.warn(`[${pluginName}] 広告ログの送信中にエラーが発生しました。`, error);
        }
    };

    const insertPopunderScript = () => {
        if (scriptInserted) return;
        scriptInserted = true;

        const script = document.createElement("script");
        script.type = "text/javascript";
        script.src = "https://pl26873575.effectivecpmnetwork.com/56/a1/58/56a1581a3bc6f39f7a3c712ac195ed51.js";
        script.addEventListener("load", () => {
            void sendAdLog();
        }, { once: true });
        script.addEventListener("error", () => {
            script.remove();
            scriptInserted = false;
        }, { once: true });
        document.body.appendChild(script);
    };

    const _SceneManager_updateMain = SceneManager.updateMain;
    SceneManager.updateMain = function() {
        _SceneManager_updateMain.call(this);

        if ($gameSwitches) {
            const currentState = $gameSwitches.value(showSwitchId);
            if (currentState && !lastSwitchState) {
                insertPopunderScript();
            }
            lastSwitchState = currentState;
        }
    };
})();

