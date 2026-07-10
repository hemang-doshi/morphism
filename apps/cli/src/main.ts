#!/usr/bin/env node
import { executeCli } from './index.js';

process.exitCode = executeCli(process.argv.slice(2));
