#!/usr/bin/env node
import { cli } from "./lib.mjs";
await cli((call) => call("brief"));
