import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { WeatherId } from './types';

const skies = {daylight:'day', sunset:'qwantani_dusk_2_puresky', night_neon:'shanghai_bund', night_rain:'shanghai_bund', garage:'studio_small_08'};
type Mood = WeatherId | 'garage';
export class Lighting {
  private cache = new Map<string,T.DataTexture>();
  private pending = new Set<string>();
  private dead = false;
  private studio: T.Texture | null;
  private dome?:T.Object3D;
  constructor(private scene:T.Scene,private world:T.Group) {
    this.studio=scene.environment;this.dome=world.getObjectByName("Sky fallback");
  }
  private request(name:string){
    if(!this.pending.has(name)){
      this.pending.add(name);
      new HDRLoader().load('/media/'+name+'.hdr',t=>{
        if(this.dead){ t.dispose(); return; }
        t.mapping=T.EquirectangularReflectionMapping;
        this.cache.set(name,t);
      },undefined,()=>console.warn('Using procedural lighting for',name));
    }
    return this.cache.get(name);
  }
  update(m:Mood,clock:number){
    const env=this.request(skies[m]);
    const backdrop=m==='garage'?this.request('shanghai_bund'):env;
    const dome=this.dome;
    if(dome)dome.visible=!backdrop;
    const s=this.scene;
    s.environment=env??this.studio;
    if(backdrop){
      s.background=backdrop;
      s.backgroundRotation.y=m==='garage'?3.45:m==='sunset'||m==='daylight'?clock*.0018:0;
      s.backgroundIntensity=m==='garage'?.12:m==='night_rain'?.12:m==='night_neon'?.29:m==='sunset'?.31:.78;
      s.backgroundBlurriness=m==='garage'?.02:0;
    }else if(s.background instanceof T.Texture)s.background=new T.Color(0x162539);
    if(env)s.environmentIntensity=m==='garage'?.69:m==='daylight'?.85:m==='sunset'?.38:m==='night_rain'?.32:.39;
  }
  dispose(){this.dead=true; for(const t of this.cache.values())t.dispose();this.studio?.dispose();}
}
