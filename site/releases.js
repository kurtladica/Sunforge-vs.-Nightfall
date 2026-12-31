import {updates} from './updates.js';
import {sizes} from './sizes.js';
const notes=[
 ['3.9.1','Fury of the Hunt','Three bosses change tactics mid-fight. Watch their crests for a warning.',
 'Hunt Cinderclaw, the Tempest Roc and the Drowned King. Each boss switches tactics at 65% and 30% health. The three bosses and four land titans have new animated models. This hotfix includes the High Tide fleets and buildings.'],
 ['3.6','Rise of the Colossi','Three larger bosses, restored siege weapons and bigger strongholds.',
 'Face a rebuilt Cinderclaw, Tempest Roc and Drowned King with new movement, attack and death animations. Catapults, trebuchets and the other siege defenses have their original mechanisms again. Buildings are about 20% larger and tower upgrades keep their height.'],
 ['3.5','Wild Hunt','Three roaming bosses, bounty rewards, and 14 redesigned naval units.',
 'Hunt Cinderclaw, the Tempest Roc, or the Drowned King. The last hit earns 4,000 credits and 20% extra damage for 20 minutes. Another kill refreshes the timer. All 14 naval units have new sailing, attack, and sinking animations.'],
 ['3.4','Tides of War','Two fleets, six sea structures, and upgraded castles and defenses.',
 'Build a harbor or a drowned shipyard from shore. Each faction gets seven naval units across three tiers. Trident guards dive and recover health in water, and upgraded buildings have distinct models. Pick a map with water.'],
 ['3.3','Wings of Dragonfall','New flight, combat, and death animations for eight flying creatures.',
 'Dragons, wyverns, and demons take flight with redesigned models and new attack and impact effects. Recruit them from upgraded Forges, Pits, Spires, and Haunts.'],
 ['3.2','Dragonfall','Dragons and demons join the war, with three tiers for every building.',
 'Expand your army to 78 recruits. Upgrade your defenses to T2 and T3, train dragons at a Spire or Haunt, and deploy demons from a Forge or Pit. Healers and builders gain custom effects.'],
 ['3.1','Ancient Legions','Redesigned chariots, infantry, siege crews, and spellcasters.',
 'Thirty legion recruits get new models and animations, from spinning chariot wheels to standards carried into battle. Choose from 70 recruits across the two factions.'],
 ['3.0','Ancient Legions','Thirty warriors inspired by ancient armies join the two factions.',
 'Recruit 15 new units on each side. Sunforge warriors wear gold armor to match their kingdom, while Nightfall fields an undead legion.'],
 ['2.9','Golden Kingdom','Sunforge gains new medieval castles, towers, and golden armor.',
 'Turn your Sunforge settlement into a fortified human kingdom. Gold details and medieval silhouettes distinguish its buildings from Nightfall strongholds.'],
 ['2.8','Nightfall Reborn','The undead faction gets its own architecture.',
 'Nightfall buildings take on different shapes and materials, making its structures easier to tell apart on the battlefield. Both armies keep the animated falls from Last Stand.'],
 ['2.7','Last Stand','Animated falls, airborne crashes, and new battlefield effects.',
 'Watch defeated fighters collapse and flying units crash. Human blood and undead ichor give the two armies different death effects. Contains stylized gore.'],
 ['2.6','March of the Legions','New idle stances, walking cycles, and attacks for all 40 recruits.',
 'Every fighter in the original two armies gets new movement and combat animations. See different stances at rest and distinct attack motions when a target comes into range.'],
 ['2.5','Living Strongholds','Animated strongholds, mines, and beacons for both sides.',
 'Bring both bases to life with animated buildings. The 40 recruits fight alongside the ten aiming siege engines from Siegecraft.'],
 ['2.4','Siegecraft','Ten siege defenses aim at targets and animate between shots.',
 'Watch catapults, ballistas, scorpions, siphons, and trebuchets track enemies. Moving arms, gears, and winches show each engine firing and resetting.'],
 ['2.3','Siege','Ten ancient siege defenses and two battle music tracks.',
 'Defend your base with five siege engines per faction. Set up an Ember Catapult or a Bone Trebuchet and fight to two new battle tracks.'],
 ['2.2','Aftermath','Forty-five sound effects and new battlefield remains.',
 'Weapon strikes, spells, and falling soldiers get a new sound set. The 40 recruits leave more detailed remains after combat. Contains stylized blood and gore.'],
 ['2.1','Battlefront','Research permanent bonuses and hear new combat sounds.',
 'Research three lasting bonuses at headquarters. New battle sounds and death effects accompany the original 40 recruits.'],
 ['2.0','Sunforge vs Nightfall','Nightfall arrives with faction selection and a 40-unit roster.',
 'Choose humans or zombies at your starting base. This is the first release with both armies, faction-specific recruitment, and computer opponents that pick a side.'],
 ['original','Sunforge Legion','The original single-faction army with 12 fighters and workers.',
 'Use a Builder to construct the Sunforge Hall and train your first recruits. Starweavers summon Emberlings, and Ironpicks build Amber Mines on resource pools. This release predates faction selection.']
];
const order = id => id==='original' ? [-1] : id.split('.').map(Number);
const compare = ([a],[b]) => {
  const left=order(a),right=order(b);
  for(let i=0;i<3;i++){
    const d=(right[i]||0)-(left[i]||0);
    if(d)return d;
  }
  return 0;
};
export const releases=notes.concat(updates).sort(compare).map(([id,title,summary,detail,bytes],index)=>({
  id,title,summary,detail,index,label:id==='original'?'Original':'v'+id,bytes:bytes??sizes[id]
}));
export const battleground={
  id:'eclipse-strait',label:'1v1 map',title:'Eclipse Strait',bytes:3015766,
  detail:'Tidewing includes this map. Only enable this separate copy with v3.9.1. Select Eclipse Strait in Custom Maps and add one opponent. Both players can choose either army. Build a shipyard between the piers south of your base.'
};
