#!/usr/bin/env node
import type { VetCliOptions } from './types.js';
export declare function parseArgs(argv: string[]): VetCliOptions | 'help' | 'version';
export declare function main(argv?: string[]): number;
