#!/usr/bin/env node
import { cli } from "./lib.mjs";
await cli((call, { days, minImportance }) => call("event-risk", { days, minImportance }));
