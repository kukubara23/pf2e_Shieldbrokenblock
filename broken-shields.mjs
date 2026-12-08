const MODULE_ID = "pf2e-broken-shields";
const AC_SETTING = "brokenShieldACBonus";

Hooks.once("init", () => {
    if (game.system.id !== "pf2e") return;
    game.settings.register(MODULE_ID, AC_SETTING, {
        name: "Grant +1 AC when raising a broken shield",
        hint: "When unchecked, raising a broken shield grants 0 AC. Shield Block remains available in either mode until the shield is destroyed.",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
        requiresReload: true
    });
});

// Capture the system getters after PF2e registers its document classes and
// before world actors are prepared. Never change stored HP or shield stats.
Hooks.once("setup", () => {
    if (game.system.id !== "pf2e") return;

    const shield = CONFIG.PF2E?.Item?.documentClasses?.shield?.prototype;
    function getterDescriptor(name) {
        for (let prototype = shield; prototype; prototype = Object.getPrototypeOf(prototype)) {
            const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
            if (descriptor) return descriptor;
        }
        return null;
    }

    const broken = getterDescriptor("isBroken");
    const bonus = getterDescriptor("acBonus");
    if (!broken?.get || !bonus?.get ||
        [broken, bonus].some((descriptor) => !descriptor.configurable)) {
        Hooks.once("ready", () => ui.notifications.error("PF2e Broken Shields could not initialize with this PF2e version."));
        return;
    }

    function usesHouseRule(item) {
        return item.actor?.isOfType("character", "npc") && item.isEquipped;
    }

    Object.defineProperties(shield, {
        isBroken: {
            ...broken,
            get() {
                // PF2e uses this flag to reject the Raise action, the raised
                // effect's predicate, and Shield Block during damage application.
                return broken.get.call(this) && !usesHouseRule(this);
            }
        },
        acBonus: {
            ...bonus,
            get() {
                // Read the original health check, including effective BT from runes.
                if (usesHouseRule(this) && broken.get.call(this)) {
                    return game.settings.get(MODULE_ID, AC_SETTING) ? 1 : 0;
                }
                return bonus.get.call(this);
            }
        }
    });
});
