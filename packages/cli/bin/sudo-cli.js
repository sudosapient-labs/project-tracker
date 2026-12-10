#!/usr/bin/env node
// @ts-check
import { run } from '../src/cli.js';

process.exitCode = await run(process.argv.slice(2));
