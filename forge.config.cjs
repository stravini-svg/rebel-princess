module.exports = {
  packagerConfig: {
    asar: true,
    executableName: "RebelPrincess",
  },
  makers: [
    {
      name: "@electron-forge/maker-squirrel",
      config: {
        name: "rebel_princess",
      },
    },
    {
      name: "@electron-forge/maker-zip",
      platforms: ["win32"],
    },
  ],
};