package app

import (
	"TDrive/backend/projection"
)

// FolderCrumb is one step of a live folder path used to locate search results.
type FolderCrumb struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	ParentID string `json:"parent_id"`
}

// GetFolderPath resolves the live folder chain from root to folderID.
func (a *App) GetFolderPath(folderID string) ([]FolderCrumb, error) {
	svc, err := a.requireReadService()
	if err != nil {
		return nil, err
	}
	chain, err := svc.FolderPath(a.ActiveChannelID(), folderID)
	if err != nil {
		return nil, err
	}
	out := make([]FolderCrumb, 0, len(chain))
	for _, f := range chain {
		out = append(out, FolderCrumb{ID: f.ID, Name: f.Name, ParentID: f.ParentID})
	}
	return out, nil
}

// GetStorageBreakdown returns real projection-backed storage statistics for
// the active drive and every known drive.
func (a *App) GetStorageBreakdown() (projection.StorageBreakdown, error) {
	svc, err := a.requireReadService()
	if err != nil {
		return projection.StorageBreakdown{}, err
	}
	return svc.StorageBreakdown(a.ActiveChannelID())
}
