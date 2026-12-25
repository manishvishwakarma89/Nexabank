const path = require("path");

module.exports = {
  output: "standalone",
  webpack: (config) => {
    // Make the `@/` path alias (jsconfig.json) resolve to the project root
    // so imports like "@/models/User" work in the Next.js build.
    config.resolve.alias["@"] = path.resolve(__dirname);
    return config;
  },
};
