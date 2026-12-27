import { getRandomValues, randomUUID } from "expo-crypto";

const runtime = globalThis as any;
runtime.crypto ??= {};
runtime.crypto.getRandomValues ??= getRandomValues;
runtime.crypto.randomUUID ??= randomUUID;
