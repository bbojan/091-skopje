using UnrealBuildTool;

public class Skopje091 : ModuleRules
{
	public Skopje091(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "ApplicationCore", "Slate", "SlateCore", "Json", "RenderCore", "RHI", "ImageCore", "ImageWrapper", "AudioMixer" });
	}
}
