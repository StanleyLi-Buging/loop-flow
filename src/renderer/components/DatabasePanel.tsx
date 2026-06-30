import React, { useState, useEffect } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import type { Skill, ReferenceCase, SkillGroup } from '@loop-types'

const DatabasePanel: React.FC = () => {
  const { t } = useI18n()
  const { 
    skills, skillGroups, referenceCases, currentProject,
    addSkill, updateSkill, removeSkill,
    addSkillGroup, removeSkillGroup,
    addReferenceCase, removeReferenceCase,
    projects
  } = useStore()

  const [activeTab, setActiveTab] = useState<'skills' | 'cases'>('skills')
  const [showImportDialog, setShowImportDialog] = useState(false)
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null)
  const [isImporting, setIsImporting] = useState(false)

  // 导入单个文件
  const handleImportFile = async (filePath: string) => {
    setIsImporting(true)
    try {
      const content = await window.electronAPI.readFileAbsolute(filePath)
      const settings = useStore.getState().settings
      const providerId = settings.defaultProvider
      let summary = t('database.noSummaryNoProvider')
      if (providerId) {
        try {
          const response = await window.electronAPI.chatWithAI(providerId, [
            { role: 'system', content: t('database.systemPromptFile') },
            { role: 'user', content: `${t('database.analyzeFile')}\n\n${content.slice(0, 5000)}` }
          ])
          summary = response.content
        } catch (err) {
          alert(t('database.generateSummaryFailed') + ' ' + (err as Error).message)
          return
        }
      }
      const newCase: ReferenceCase = {
        id: `case-${Date.now()}`,
        name: filePath.split(/[\\/]/).pop() || t('database.untitledFile'),
        filePath,
        type: 'file',
        skillId: '',
        summary,
        scope: 'global',
        projectIds: [],
        createdAt: new Date().toISOString()
      }
      addReferenceCase(newCase)
    } finally {
      setIsImporting(false)
    }
  }

  // 导入整个文件夹
  const handleImportDirectory = async (dirPath: string) => {
    setIsImporting(true)
    try {
      const settings = useStore.getState().settings
      const providerId = settings.defaultProvider
      let summary = t('database.noSummaryNoProvider')
      let fileEntries: string[] = []
      try {
        fileEntries = await window.electronAPI.listDirectory(dirPath)
      } catch (err) {
        alert(t('database.readDirFailed') + ' ' + (err as Error).message)
        return
      }
      if (providerId) {
        try {
          const response = await window.electronAPI.chatWithAI(providerId, [
            { role: 'system', content: t('database.systemPromptDir') },
            { role: 'user', content: `${t('database.analyzeDir')}\n\n${t('database.dirPath')}${dirPath}\n\n${t('database.containsFiles')}\n${fileEntries.join('\n')}` }
          ])
          summary = response.content
        } catch (err) {
          alert(t('database.generateSummaryFailed') + ' ' + (err as Error).message)
          return
        }
      }
      const newCase: ReferenceCase = {
        id: `case-${Date.now()}`,
        name: dirPath.split(/[\\/]/).pop() || t('database.untitledFolder'),
        filePath: dirPath,
        type: 'directory',
        fileEntries,
        skillId: '',
        summary,
        scope: 'global',
        projectIds: [],
        createdAt: new Date().toISOString()
      }
      addReferenceCase(newCase)
    } finally {
      setIsImporting(false)
    }
  }

  // 按分组组织 Skills
  const groupedSkills = skillGroups.map(group => ({
    ...group,
    skills: skills.filter(s => s.groupId === group.id)
  }))
  const ungroupedSkills = skills.filter(s => !s.groupId)
  
  // 获取当前项目可用的 Skills（global + 当前项目）
  const availableSkills = currentProject 
    ? skills.filter(s => 
        s.scope === 'global' || 
        (s.scope === 'project' && s.projectIds.includes(currentProject.id))
      )
    : skills.filter(s => s.scope === 'global')
  
  const handleImportSkill = async () => {
    const filePath = await window.electronAPI.selectFile()
    if (!filePath) return

    try {
      const content = await window.electronAPI.readFileAbsolute(filePath)
      const fileName = filePath.split(/[\\/]/).pop() || t('database.importedSkill')
      const name = fileName.replace(/\.md$/i, '')
      const skillId = `skill-${Date.now()}`

      // {t('common.save')} Skill 文件到应用存储目录
      const savedFilePath = await window.electronAPI.skillSaveFile(skillId, filePath, content)

      const newSkill: Skill = {
        id: skillId,
        name,
        description: t('database.importedSkillDesc'),
        content,
        contentFilePath: savedFilePath,
        scope: 'global',
        projectIds: [],
        groupId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        source: 'import'
      }
      addSkill(newSkill)
    } catch (err) {
      alert(t('database.importFailed') + ' ' + (err as Error).message)
    }
    setShowImportDialog(false)
  }

  const handleImportFolder = async () => {
    // 文件夹{t('database.import')}：先选择 SKILL.md 文件，然后提示手动上传参考文件
    const filePath = await window.electronAPI.selectFile()
    if (!filePath) return

    try {
      const content = await window.electronAPI.readFileAbsolute(filePath)
      const fileName = filePath.split(/[\\/]/).pop() || t('database.importedSkill')
      const name = fileName.replace(/\.md$/i, '')
      const skillId = `skill-${Date.now()}`

      // {t('common.save')} Skill 文件到应用存储目录
      const savedFilePath = await window.electronAPI.skillSaveFile(skillId, filePath, content)

      const newSkill: Skill = {
        id: skillId,
        name,
        description: t('database.importedFolderSkillDesc'),
        content,
        contentFilePath: savedFilePath,
        scope: 'global',
        projectIds: [],
        groupId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        source: 'import'
      }
      addSkill(newSkill)

      alert(t('database.importSuccess'))
    } catch (err) {
      alert(t('database.importFailed') + ' ' + (err as Error).message)
    }
    setShowImportDialog(false)
  }
  
  const handleAddGroup = () => {
    const name = prompt(t('database.groupNamePrompt'))
    if (name) {
      addSkillGroup({
        id: `group-${Date.now()}`,
        name,
        createdAt: new Date().toISOString()
      })
    }
  }
  
  return (
    <div>
      {/* 标签切换 */}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab('skills')}
          className={`flex-1 px-3 py-2 text-xs font-medium ${
            activeTab === 'skills' 
              ? 'text-loop-primary border-b-2 border-loop-primary' 
              : 'text-loop-text-secondary hover:text-loop-text'
          }`}
        >
          Skills ({availableSkills.length})
        </button>
        <button
          onClick={() => setActiveTab('cases')}
          className={`flex-1 px-3 py-2 text-xs font-medium ${
            activeTab === 'cases' 
              ? 'text-loop-primary border-b-2 border-loop-primary' 
              : 'text-loop-text-secondary hover:text-loop-text'
          }`}
        >
          {t('database.cases')} ({referenceCases.length})
        </button>
      </div>
      
      {/* 操作栏 */}
      <div className="p-2 border-b flex gap-2">
        {activeTab === 'skills' && (
          <>
            <button
              onClick={() => setShowImportDialog(true)}
              className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-loop-primary text-white text-xs hover:bg-loop-primary-hover transition-colors"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 4v16m8-8H4" />
              </svg>
              {t('database.import')}
            </button>
            <button
              onClick={handleAddGroup}
              className="flex items-center justify-center p-1.5 rounded-lg border border-loop-border hover:bg-loop-bg text-loop-text-secondary"
              title={t("database.newGroup")}
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 7.5a1.5 1.5 0 011.5-1.5h4.5a1.5 1.5 0 011.5 1.5v4.5a1.5 1.5 0 01-1.5 1.5H4.5a1.5 1.5 0 01-1.5-1.5V7.5zM3 15a1.5 1.5 0 011.5-1.5h4.5a1.5 1.5 0 011.5 1.5v4.5a1.5 1.5 0 01-1.5 1.5H4.5a1.5 1.5 0 01-1.5-1.5V15zM13.5 6a1.5 1.5 0 011.5-1.5h4.5a1.5 1.5 0 011.5 1.5v4.5a1.5 1.5 0 01-1.5 1.5h-4.5a1.5 1.5 0 01-1.5-1.5V6zM13.5 15a1.5 1.5 0 011.5-1.5h4.5a1.5 1.5 0 011.5 1.5v4.5a1.5 1.5 0 01-1.5 1.5h-4.5a1.5 1.5 0 01-1.5-1.5V15z" />
              </svg>
            </button>
          </>
        )}
        {activeTab === 'cases' && (
          <div className="flex flex-col gap-2 w-full">
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const filePath = await window.electronAPI.selectFile()
                  if (!filePath) return
                  await handleImportFile(filePath)
                }}
                disabled={isImporting}
                className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-loop-primary text-white text-xs hover:bg-loop-primary-hover transition-colors disabled:opacity-50"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 4v16m8-8H4" />
                </svg>
                {t('database.uploadFile')}
              </button>
              <button
                onClick={async () => {
                  const dirPath = await window.electronAPI.selectFolder()
                  if (!dirPath) return
                  await handleImportDirectory(dirPath)
                }}
                disabled={isImporting}
                className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-loop-primary text-white text-xs hover:bg-loop-primary-hover transition-colors disabled:opacity-50"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 7.5A2.25 2.25 0 015.25 5.25h3.879a2.25 2.25 0 011.59.659l.93.93a2.25 2.25 0 001.59.659H20.25A2.25 2.25 0 0122.5 9.75v10.5A2.25 2.25 0 0120.25 22.5H5.25A2.25 2.25 0 013 20.25V7.5z" />
                </svg>
                {t('database.selectFolder')}
              </button>
            </div>
            {isImporting && (
              <div className="flex items-center gap-2 px-2 py-1.5 bg-blue-50 rounded-lg text-xs text-blue-700">
                <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                {t('database.generatingSummary')}
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* 内容列表 */}
      <div className="p-2 space-y-2">
        {activeTab === 'skills' && (
          <>
            {/* 分组 Skills */}
            {groupedSkills.map(group => (
              <div key={group.id} className="border rounded-lg overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-loop-bg border-b">
                  <span className="text-xs font-medium text-loop-text">{group.name}</span>
                  <button
                    onClick={() => removeSkillGroup(group.id)}
                    className="p-1 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
                  >
                    <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="divide-y">
                  {group.skills.map(skill => (
                    <SkillItem 
                      key={skill.id} 
                      skill={skill} 
                      onEdit={() => setEditingSkill(skill)}
                      onDelete={() => removeSkill(skill.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
            
            {/* {t('database.ungrouped')} Skills */}
            {ungroupedSkills.length > 0 && (
              <div className="border rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-loop-bg border-b">
                  <span className="text-xs font-medium text-loop-text-secondary">{t('database.ungrouped')}</span>
                </div>
                <div className="divide-y">
                  {ungroupedSkills.map(skill => (
                    <SkillItem 
                      key={skill.id} 
                      skill={skill}
                      onEdit={() => setEditingSkill(skill)}
                      onDelete={() => removeSkill(skill.id)}
                    />
                  ))}
                </div>
              </div>
            )}
            
            {skills.length === 0 && (
              <div className="text-center py-8 text-xs text-loop-text-secondary">
                <svg className="w-8 h-8 mx-auto mb-2 text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
                <p>{t('database.noSkills')}</p>
                <p className="mt-1 text-loop-text-secondary">点击上方{t('database.import')}按钮添加</p>
              </div>
            )}
          </>
        )}
        
        {activeTab === 'cases' && (
          <>
            {referenceCases.map(caseItem => {
              const parentSkill = skills.find(s => s.id === caseItem.skillId)
              return (
                <CaseItem key={caseItem.id} caseItem={caseItem} parentSkill={parentSkill} onDelete={() => removeReferenceCase(caseItem.id)} />
              )
            })}
            
            {referenceCases.length === 0 && (
              <div className="text-center py-8 text-xs text-loop-text-secondary">
                <svg className="w-8 h-8 mx-auto mb-2 text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
                <p>{t('database.noCases')}</p>
                <p className="mt-1 text-loop-text-secondary">{t('database.clickUploadToAdd')}</p>
              </div>
            )}
          </>
        )}
      </div>
      
      {/* {t('database.import')}对话框 */}
      {showImportDialog && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-loop-panel rounded-lg p-4 w-80 shadow-lg">
            <h3 className="text-sm font-medium text-loop-text mb-3">{t('database.import')} Skill</h3>
            <div className="space-y-2">
              <button
                onClick={handleImportSkill}
                className="w-full px-3 py-2 rounded-lg border hover:bg-loop-bg text-sm text-left"
              >
                <span className="font-medium">从文件{t('database.import')}</span>
                <p className="text-xs text-loop-text-secondary">{t('database.selectSkillFile')}</p>
              </button>
              <button
                onClick={handleImportFolder}
                className="w-full px-3 py-2 rounded-lg border hover:bg-loop-bg text-sm text-left"
              >
                <span className="font-medium">从文件夹{t('database.import')}</span>
                <p className="text-xs text-loop-text-secondary">{t('database.selectSkillFileWithRef')}</p>
              </button>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                onClick={() => setShowImportDialog(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-loop-text-secondary hover:bg-loop-bg"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* 编辑 Skill 对话框 */}
      {editingSkill && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-loop-panel rounded-lg p-4 w-96 shadow-lg max-h-[80vh] flex flex-col">
            <h3 className="text-sm font-medium text-loop-text mb-3">{t('database.editSkill')}</h3>
            <div className="flex-1 overflow-y-auto space-y-3">
              <div>
                <label className="text-xs text-loop-text-secondary">{t('common.name')}</label>
                <input
                  type="text"
                  value={editingSkill.name}
                  onChange={(e) => setEditingSkill({ ...editingSkill, name: e.target.value })}
                  className="w-full mt-1 px-2 py-1.5 border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-loop-text-secondary">{t('common.description')}</label>
                <textarea
                  value={editingSkill.description}
                  onChange={(e) => setEditingSkill({ ...editingSkill, description: e.target.value })}
                  className="w-full mt-1 px-2 py-1.5 border rounded-lg text-sm resize-none"
                  rows={2}
                />
              </div>
              <div>
                <label className="text-xs text-loop-text-secondary">{t('database.scope')}</label>
                <div className="mt-1.5 space-y-1.5 max-h-32 overflow-y-auto loop-scrollbar border rounded-lg p-2">
                  {projects.length === 0 ? (
                    <p className="text-xs text-loop-text-secondary py-1">{t('database.noProjects')}</p>
                  ) : (
                    <>
                      {/* 全局选项 */}
                      <label className="flex items-center gap-2 cursor-pointer hover:bg-loop-bg rounded px-1 py-0.5">
                        <input
                          type="checkbox"
                          checked={editingSkill.scope === 'global' || editingSkill.projectIds.length === 0}
                          onChange={() => setEditingSkill({ ...editingSkill, scope: 'global', projectIds: [] })}
                          className="w-3.5 h-3.5 rounded border-gray-300 text-loop-primary focus:ring-loop-primary"
                        />
                        <span className="text-xs text-loop-text">{t('database.globalAllProjects')}</span>
                      </label>
                      <div className="border-t border-gray-100 my-1" />
                      {/* 项目列表 */}
                      {projects.map(proj => (
                        <label key={proj.id} className="flex items-center gap-2 cursor-pointer hover:bg-loop-bg rounded px-1 py-0.5">
                          <input
                            type="checkbox"
                            checked={editingSkill.projectIds.includes(proj.id)}
                            onChange={(e) => {
                              const isChecked = e.target.checked
                              let newProjectIds: string[]
                              if (isChecked) {
                                newProjectIds = [...editingSkill.projectIds, proj.id]
                              } else {
                                newProjectIds = editingSkill.projectIds.filter(id => id !== proj.id)
                              }
                              // 如果选中了项目，自动设为 project 范围
                              const newScope = newProjectIds.length > 0 ? 'project' : 'global'
                              setEditingSkill({ ...editingSkill, scope: newScope, projectIds: newProjectIds })
                            }}
                            className="w-3.5 h-3.5 rounded border-gray-300 text-loop-primary focus:ring-loop-primary"
                          />
                          <span className="text-xs text-loop-text truncate">{proj.name}</span>
                        </label>
                      ))}
                    </>
                  )}
                </div>
                <p className="text-[10px] text-loop-text-secondary mt-1">
                  {editingSkill.scope === 'global' 
                    ? t('database.globalScopeHint') 
                    : t('database.selectedProjects', { count: editingSkill.projectIds.length })
                  }
                </p>
              </div>
              <div>
                <label className="text-xs text-loop-text-secondary">{t('common.content')}</label>
                <textarea
                  value={editingSkill.content}
                  onChange={(e) => setEditingSkill({ ...editingSkill, content: e.target.value })}
                  className="w-full mt-1 px-2 py-1.5 border rounded-lg text-sm font-mono text-xs resize-none"
                  rows={8}
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setEditingSkill(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-loop-text-secondary hover:bg-loop-bg"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={() => {
                  updateSkill(editingSkill.id, editingSkill)
                  setEditingSkill(null)
                }}
                className="px-3 py-1.5 rounded-lg text-xs bg-loop-primary text-white hover:bg-loop-primary-hover"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Skill 列表项组件
interface SkillItemProps {
  skill: Skill
  onEdit: () => void
  onDelete: () => void
}

const SkillItem: React.FC<SkillItemProps> = ({ skill, onEdit, onDelete }) => {
  const { t } = useI18n()
  return (
    <div className="p-3 hover:bg-loop-bg transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <svg className="w-4 h-4 text-purple-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
          </svg>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-loop-text truncate">{skill.name}</span>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium leading-none ${
                skill.scope === 'global' 
                  ? 'bg-loop-bg text-loop-text-secondary' 
                  : 'bg-blue-50 text-blue-600'
              }`}>
                {skill.scope === 'global' ? t('database.global') : t('database.project')}
              </span>
            </div>
            <p className="text-xs text-loop-text-secondary truncate mt-0.5">{skill.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onEdit}
            className="p-1 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
            </svg>
          </button>
          <button
            onClick={onDelete}
            className="p-1 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

const CaseItem: React.FC<{ caseItem: ReferenceCase; parentSkill: Skill | undefined; onDelete: () => void }> = ({ caseItem, parentSkill, onDelete }) => {
  const { t } = useI18n()
  const [fileExists, setFileExists] = useState<boolean | null>(null)

  useEffect(() => {
    window.electronAPI.skillFileExists(caseItem.filePath)
      .then((exists: boolean) => setFileExists(exists))
      .catch(() => setFileExists(false))
  }, [caseItem.filePath])

  return (
    <div className="border rounded-lg p-3 hover:bg-loop-bg transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4 text-blue-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {caseItem.type === 'directory' ? (
              <path d="M3 7.5A2.25 2.25 0 015.25 5.25h3.879a2.25 2.25 0 011.59.659l.93.93a2.25 2.25 0 001.59.659H20.25A2.25 2.25 0 0122.5 9.75v10.5A2.25 2.25 0 0120.25 22.5H5.25A2.25 2.25 0 013 20.25V7.5z" />
            ) : (
              <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            )}
          </svg>
          <span className="text-sm font-medium text-loop-text">{caseItem.name}</span>
          {fileExists === false && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-red-50 text-red-500">
              {caseItem.type === 'directory' ? t('database.folderNotExists') : t('database.fileNotExists')}
            </span>
          )}
        </div>
        <button
          onClick={onDelete}
          className="p-1 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
        >
          <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <p className="text-xs text-loop-text-secondary mt-1 line-clamp-2">{caseItem.summary}</p>
      {fileExists === false && (
        <p className="text-[10px] text-red-400 mt-1">{t('database.originalLocationNotFound', { type: caseItem.type === 'directory' ? t('database.folder') : t('database.file') })}: {caseItem.filePath}</p>
      )}
      {caseItem.type === 'directory' && caseItem.fileEntries && caseItem.fileEntries.length > 0 && (
        <div className="mt-2 text-[10px] text-loop-text-secondary bg-loop-bg rounded px-2 py-1">
          <div className="font-medium mb-0.5">{t('database.containsFiles')}:</div>
          <div className="line-clamp-3">{caseItem.fileEntries.join(', ')}</div>
        </div>
      )}
      {caseItem.skillId && parentSkill && (
        <div className="mt-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-600 border border-blue-200">
            {parentSkill.name}
          </span>
        </div>
      )}
    </div>
  )
}

export default DatabasePanel
