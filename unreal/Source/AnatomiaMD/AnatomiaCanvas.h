#pragma once
#include "CoreMinimal.h"
#include "UObject/WeakObjectPtrTemplates.h"
#include "Widgets/SCompoundWidget.h"

class AAnatomiaController;

// Surface transparente sous les panneaux : recoit directement la souris et le clavier.
class SAnatomiaCanvas : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SAnatomiaCanvas) {}
	SLATE_END_ARGS()

	void Construct(const FArguments& Args, AAnatomiaController* InViewer);
	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual FReply OnMouseButtonDown(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseButtonDoubleClick(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseButtonUp(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseMove(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual FReply OnMouseWheel(const FGeometry& Geometry, const FPointerEvent& Event) override;
	virtual void OnMouseLeave(const FPointerEvent& Event) override;
	virtual void OnMouseCaptureLost(const FCaptureLostEvent& Event) override;
	virtual FReply OnKeyDown(const FGeometry& Geometry, const FKeyEvent& Event) override;

private:
	static FVector2D PixelOf(const FGeometry& Geometry, const FPointerEvent& Event);

	TWeakObjectPtr<AAnatomiaController> Viewer;
	FVector2D Last = FVector2D::ZeroVector;
	float Travel = 0.f;
	bool bPressed = false;
	bool bDoubleClick = false;
};
