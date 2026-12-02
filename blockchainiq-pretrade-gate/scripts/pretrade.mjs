#!/usr/bin/env node
import { cli, pretradeCheck } from "./lib.mjs";
await cli((call, { days }) => pretradeCheck(call, { days }));
