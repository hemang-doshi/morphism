#!/usr/bin/env node
import { executeCli } from './index.js';

process.exitCode = await executeCli(process.argv.slice(2));
