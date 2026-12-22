import Sigma from 'sigma';
import { EdgeArrowProgram } from 'sigma/rendering';
import EdgeCurveProgram, { EdgeCurvedArrowProgram } from '@sigma/edge-curve';
import { createNodeBorderProgram } from '@sigma/node-border';
import FA2Layout from 'graphology-layout-forceatlas2/worker';
window.SigmaKit={Sigma,EdgeArrowProgram,EdgeCurveProgram,EdgeCurvedArrowProgram,createNodeBorderProgram,FA2Layout};
