import {defineConfig} from "@playwright/test";
export default defineConfig({testDir:"./tests",testMatch:"**/*.spec.ts",use:{baseURL:process.env.VYAPAI_TEST_URL??"http://localhost:3000",launchOptions:process.env.VYAPAI_CHROMIUM?{executablePath:process.env.VYAPAI_CHROMIUM}:undefined},fullyParallel:true,workers:2});
