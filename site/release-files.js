// Version IDs match the site's existing deep links. Use the exact uploaded names.
const assets = {
  "original": ["original", "Sunforge-Legion.rwmod", "Sunforge-Legion.zip"],
  "2.0": ["v2.0", "Sunforge-Nightfall-v2.rwmod", "Sunforge-Nightfall-v2.zip"],
  "2.1": ["v2.1", "Sunforge-Nightfall-v2.1.rwmod", "Sunforge-Nightfall-v2.1.zip"],
  "2.2": ["v2.2", "Sunforge-Nightfall-v2.2.rwmod", "Sunforge-Nightfall-v2.2.zip"],
  "2.3": ["v2.3", "Sunforge-Nightfall-v2.3.rwmod", "Sunforge-Nightfall-v2.3.zip"],
  "2.4": ["v2.4", "Sunforge-Nightfall-v2.4.rwmod", "Sunforge-Nightfall-v2.4.zip"],
  "2.5": ["v2.5", "Sunforge-Nightfall-v2.5.rwmod", "Sunforge-Nightfall-v2.5.zip"],
  "2.6": ["v2.6", "Sunforge-Nightfall-v2.6.rwmod", "Sunforge-Nightfall-v2.6.zip"],
  "2.7": ["v2.7", "Sunforge-Nightfall-v2.7.rwmod", "Sunforge-Nightfall-v2.7.zip"],
  "2.8": ["v2.8", "Sunforge-Nightfall-v2.8.rwmod", "Sunforge-Nightfall-v2.8.zip"],
  "2.9": ["v2.9", "Sunforge-Nightfall-v2.9.rwmod", "Sunforge-Nightfall-v2.9.zip"],
  "3.0": ["v3.0", "Sunforge-Nightfall-v3.0.rwmod", "Sunforge-Nightfall-v3.0.zip"],
  "3.1": ["v3.1", "Sunforge-Nightfall-v3.1.rwmod", "Sunforge-Nightfall-v3.1.zip"],
  "3.2": ["v3.2", "Sunforge-Nightfall-v3.2.rwmod", "Sunforge-Nightfall-v3.2.zip"],
  "3.3": ["v3.3", "Sunforge-Nightfall-v3.3.rwmod", "Sunforge-Nightfall-v3.3.zip"],
  "3.4": ["v3.4", "Sunforge-Nightfall-v3.4.rwmod", "Sunforge-Nightfall-v3.4.zip"],
  "3.5": ["v3.5", "Sunforge-Nightfall-v3.5.rwmod", "Sunforge-Nightfall-v3.5.zip"],
  "3.6": ["v3.6", "Sunforge-Nightfall-v3.6.rwmod", "Sunforge-Nightfall-v3.6.zip"],
  "3.7": ["v3.7", "Sunforge-Nightfall-v3.7.rwmod", "Sunforge-Nightfall-v3.7.zip"],
  "3.8": ["v3.8", "Sunforge-Nightfall-v3.8.rwmod", "Sunforge-Nightfall-v3.8.zip"],
  "3.9.1": ["v3.9.1", "Sunforge-Nightfall-v3.9.1.rwmod", "Sunforge-Nightfall-v3.9.1.zip"],
  "eclipse-strait": ["v3.9.1", "Eclipse-Strait.rwmod", "Eclipse-Strait.zip"],
  "4.0": ["v4.0", "Sunforge-Nightfall-v4.0.rwmod", "Sunforge-Nightfall-v4.0.zip"],
  "4.1": ["v4.1", "Sunforge-Nightfall-v4.1.rwmod", "Sunforge-Nightfall-v4.1.zip"],
  "4.2": ["v4.2", "Sunforge-Nightfall-v4.2.rwmod", "Sunforge-Nightfall-v4.2.zip"],
  "4.3": ["v4.3", "Sunforge-Nightfall-v4.3.rwmod", "Sunforge-Nightfall-v4.3.zip"]
};
export const releasesUrl='https://github.com/kurtladica/Sunforge-vs.-Nightfall/releases';
export function releaseLinks(id) {
  if (!Object.hasOwn(assets,id)) throw new Error('Unknown release');
  const [tag,mod,zip]=assets[id];
  return {page:releasesUrl+'/tag/'+tag,mod:releasesUrl+'/download/'+tag+'/'+mod,
    zip:releasesUrl+'/download/'+tag+'/'+zip};
}
