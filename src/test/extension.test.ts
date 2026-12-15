import * as assert from 'assert';
import * as vscode from 'vscode';

suite('RepoScope Extension Test Suite', () => {
  test('activates and registers RepoScope commands', async () => {
    const extension = vscode.extensions.all.find(
      (candidate) => candidate.packageJSON.name === 'reposcope-js-dependency-graph'
    );

    assert.ok(extension, 'RepoScope extension should be available');

    await extension.activate();

    const commands = await vscode.commands.getCommands(true);

    assert.ok(
      commands.includes('reposcope.openDashboard'),
      'Open Dashboard command should be registered'
    );
    assert.ok(
      commands.includes('reposcope.analyzeWorkspace'),
      'Analyze Workspace command should be registered'
    );
  });
});