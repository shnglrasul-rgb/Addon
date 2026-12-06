import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const OBJECTIVES = { xp: "nova_xp", level: "nova_level", kills: "nova_kills" };
const RIFLE_ID = "nova:pulse_rifle";
const PAD_ID = "nova:datapad";
const XP_PER_KILL = 25;

function objective(id) {
  try { return world.scoreboard.getObjective(id) ?? world.scoreboard.addObjective(id, id); }
  catch { return world.scoreboard.getObjective(id); }
}
function score(player, id) {
  try { return objective(id)?.getScore(player) ?? 0; } catch { return 0; }
}
function setScore(player, id, value) {
  try { objective(id)?.setScore(player, Math.max(0, Math.floor(value))); } catch {}
}
function addXP(player, amount) {
  let xp = score(player, OBJECTIVES.xp) + amount;
  let level = Math.max(1, score(player, OBJECTIVES.level) || 1);
  let needed = level * 100;
  while (xp >= needed) {
    xp -= needed;
    level++;
    try { player.sendMessage(`§b[NOVA] §fНовый уровень: §e${level}§f!`); } catch {}
    try { player.playSound("random.levelup"); } catch {}
    needed = level * 100;
  }
  setScore(player, OBJECTIVES.xp, xp);
  setScore(player, OBJECTIVES.level, level);
}
function firePulse(player) {
  try {
    const hits = player.getEntitiesFromViewDirection({ maxDistance: 32 });
    const target = hits.find((hit) => hit.entity && hit.entity.id !== player.id)?.entity;
    if (target) {
      target.applyDamage(12);
      try { target.dimension.spawnParticle("minecraft:critical_hit_emitter", target.location); } catch {}
      player.sendMessage("§b[NOVA] §fИмпульс попал в цель.");
    } else {
      player.sendMessage("§7[NOVA] Выстрел произведён.");
    }
    try { player.playSound("random.fizz"); } catch {}
  } catch (error) {
    player.sendMessage("§c[NOVA] Не удалось выполнить выстрел.");
  }
}
async function openDatapad(player) {
  const level = Math.max(1, score(player, OBJECTIVES.level) || 1);
  const xp = score(player, OBJECTIVES.xp);
  const kills = score(player, OBJECTIVES.kills);
  const form = new ActionFormData()
    .title("§bPROJECT NOVA")
    .body(`§fУровень: §e${level}\n§fОпыт: §a${xp}/${level * 100}\n§fУничтожено целей: §c${kills}\n\n§7Система развития NOVA активна.`)
    .button("Обновить статус")
    .button("Закрыть");
  try { await form.show(player); } catch {}
}
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  for (const id of Object.values(OBJECTIVES)) objective(id);
  if (score(player, OBJECTIVES.level) < 1) setScore(player, OBJECTIVES.level, 1);
  player.sendMessage("§b[PROJECT NOVA] §fСистема запущена. Создай винтовку и планшет на верстаке.");
});
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (!source || source.typeId !== "minecraft:player" || !itemStack) return;
  if (itemStack.typeId === RIFLE_ID) firePulse(source);
  if (itemStack.typeId === PAD_ID) openDatapad(source);
});
world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
  const killer = damageSource.damagingEntity;
  if (!killer || killer.typeId !== "minecraft:player") return;
  if (deadEntity.typeId === "nova:sentinel" || deadEntity.matches({ families: ["monster"] })) {
    addXP(killer, XP_PER_KILL);
    setScore(killer, OBJECTIVES.kills, score(killer, OBJECTIVES.kills) + 1);
  }
});
system.runInterval(() => {
  for (const player of world.getPlayers()) {
    const level = Math.max(1, score(player, OBJECTIVES.level) || 1);
    const xp = score(player, OBJECTIVES.xp);
    player.onScreenDisplay.setActionBar(`§bNOVA §7| §fLV ${level} §7| §aXP ${xp}/${level * 100}`);
  }
}, 20);
