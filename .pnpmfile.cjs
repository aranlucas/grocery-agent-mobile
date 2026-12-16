// CopilotKit core uses Zod 3. Give its React Native adapter the same compatible
// version so both resolve one AG-UI client class with the same private fields.
module.exports = {
  hooks: {
    readPackage(pkg) {
      if (pkg.name === "@copilotkit/react-native" && pkg.version === "1.92.1") {
        delete pkg.peerDependencies.zod;
        delete pkg.peerDependenciesMeta.zod;
        pkg.dependencies.zod = "3.25.76";
      }
      return pkg;
    },
  },
};
