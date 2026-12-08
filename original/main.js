import { Visualizer } from './visualizer.js';
import { present } from './presentation.js';
const viz=new Visualizer(document.getElementById('canvas'),null);
viz.resize();viz.load();present(viz);viz.start();
window.addEventListener('resize',()=>viz.resize());
new ResizeObserver(()=>viz.resize()).observe(document.getElementById('canvas-wrap'));
