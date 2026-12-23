using UnrealBuildTool;
public class AnatomiaMD : ModuleRules {
  public AnatomiaMD(ReadOnlyTargetRules Target) : base(Target) {
    PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore" });
    PrivateDependencyModuleNames.AddRange(new[] { "AnatomyCore", "ProceduralMeshComponent", "Slate", "SlateCore" });
  }
}
