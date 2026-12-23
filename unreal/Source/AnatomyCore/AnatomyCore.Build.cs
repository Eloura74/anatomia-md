using UnrealBuildTool;
public class AnatomyCore : ModuleRules {
  public AnatomyCore(ReadOnlyTargetRules Target) : base(Target) {
    PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine" });
    
  }
}
