{
  description = "Reproducible arm64 macOS environment for the Turborepo vs. Vite Task benchmark";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      system = "aarch64-darwin";
      pkgs = import nixpkgs { inherit system; };
      pnpm = pkgs.stdenvNoCC.mkDerivation {
        pname = "pnpm";
        version = "12.6.0";

        src = pkgs.fetchurl {
          url = "https://registry.npmjs.org/@pnpm/exe.darwin-arm64/-/exe.darwin-arm64-12.6.0.tgz";
          hash = "sha256-0QnxssVtrJSXimrXvNvhiAnR9DmA8VzurvKHW0aMC3g=";
        };

        sourceRoot = "package";
        dontBuild = true;

        installPhase = ''
          runHook preInstall
          install -Dm755 pnpm $out/bin/pnpm
          runHook postInstall
        '';
      };
    in
    {
      devShells.${system}.default = pkgs.mkShellNoCC {
        packages = [
          pkgs.nodejs_24
          pnpm
          pkgs.hyperfine
        ];

        TURBO_TELEMETRY_DISABLED = "1";
        VP_NO_UPDATE_CHECK = "1";
      };
    };
}
