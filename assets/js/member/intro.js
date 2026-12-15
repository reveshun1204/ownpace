const lengthOf = text => Array.from(text.trim()).length;

export function setupIntro(mount, request, expired) {
  const find = selector => mount.querySelector(selector);
  mount.innerHTML = `
    <p class="member-intro" hidden></p>
    <button type="button" class="member-button" data-edit disabled>一言を追加</button>
    <dialog class="directory-dialog intro-editor" aria-labelledby="intro-heading">
      <header class="directory-dialog-top"><h2 id="intro-heading">一言を編集</h2><button type="button" data-close>閉じる</button></header>
      <form class="directory-dialog-body">
        <p class="intro-help">保存すると登録メンバーがプロフィールで読めます。空欄で保存すると削除されます。</p>
        <div class="intro-mode" role="group" aria-label="一言の作り方" hidden>
          <button type="button" aria-pressed="true" data-hand>自分で書く</button>
          <button type="button" aria-pressed="false" data-auto>AIで作る</button>
        </div>
        <section data-ai hidden>
          <label for="intro-keys">キーワードから下書き（任意）</label>
          <input id="intro-keys" autocomplete="off" placeholder="例：ガード、スリー好き、人見知り">
          <p class="intro-help">80文字まで。作成時にキーワードをCloudflareに送信します。名前や連絡先は入れないでください。</p>
          <button type="button" data-generate disabled>AIで下書きを作る</button>
          <div data-preview hidden><p></p><button type="button" data-apply>この文章を使う</button></div>
          <p role="status" data-result></p>
        </section>
        <label for="intro-text">一言</label>
        <textarea id="intro-text" rows="4" placeholder="バスケの楽しみ方や、好きなプレーなど" aria-describedby="intro-count"></textarea>
        <div class="intro-actions"><span id="intro-count"></span><button class="member-button" type="submit">保存する</button></div>
        <p role="alert"></p>
      </form>
    </dialog><p role="status" data-saved></p>`;
  const editor=find('dialog'), open=find('[data-edit]'), text=find('textarea'), save=find('[type=submit]');
  const keys=find('input'), generate=find('[data-generate]'), result=find('[data-result]'), preview=find('[data-preview]');
  const message=find('.member-intro'), close=find('[data-close]'), error=find('[role=alert]');
  let saved='', waiting=false, writing=false, revision=0;
  function display(value){
    saved=value?.trim()||'';
    message.textContent=saved;
    message.hidden=!saved;
    open.textContent=saved?'一言を編集':'一言を追加';
    open.disabled=false;
  }
  function refresh(){
    const count=lengthOf(text.value);
    find('#intro-count').textContent=count+' / 140文字';
    text.setAttribute('aria-invalid', String(count>140));
    save.disabled=writing||count>140||text.value.trim()===saved;
    generate.disabled=waiting||writing||!keys.value.trim()||lengthOf(keys.value)>80;
    close.disabled=writing;
    text.readOnly=keys.readOnly=writing;
    find('[data-apply]').disabled=writing;
  }
  function mode(ai){
    find('[data-hand]').setAttribute('aria-pressed',String(!ai));
    find('[data-auto]').setAttribute('aria-pressed',String(ai));
    find('[data-ai]').hidden=!ai;
  }
  find('[data-hand]').onclick=()=>mode(false);
  find('[data-auto]').onclick=()=>mode(true);
  open.onclick=()=>{
    mode(false);
    text.value=saved;
    keys.value=result.textContent=error.textContent=find('[data-saved]').textContent='';
    preview.hidden=true;
    refresh();
    editor.showModal();
  };
  close.onclick=()=>editor.close();
  editor.oncancel=e=>{if(writing)e.preventDefault();};
  editor.onclose=()=>{revision++;waiting=false;};
  text.oninput=()=>{error.textContent='';refresh();};
  keys.oninput=()=>{
    revision++;
    preview.hidden=true;
    result.textContent=lengthOf(keys.value)>80?'80文字以内にしてください。':'';
    refresh();
  };
  keys.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();generate.click();}};
  generate.onclick=async()=>{
    const current=++revision;
    waiting=true;preview.hidden=true;result.textContent='下書きを作っています…';refresh();
    try{
      const data=await request('intro_draft',{keywords:keys.value.trim()});
      if(current!==revision)return;
      preview.querySelector('p').textContent=data.draft;
      preview.hidden=false;result.textContent='内容を確認してから使ってください。';
    }catch(e){
      if(e.kind==='auth')return expired(e);
      if(current===revision)result.textContent=e.status===429?'作成回数の上限です。時間をおいてください。':'下書きを作れませんでした。手入力でも保存できます。';
    }finally{waiting=false;refresh();}
  };
  find('[data-apply]').onclick=()=>{
    text.value=preview.querySelector('p').textContent;mode(false);
    preview.hidden=true;result.textContent='';error.textContent='';refresh();text.focus();
  };
  find('form').onsubmit=async e=>{
    e.preventDefault();
    if(save.disabled)return;
    writing=true;refresh();error.textContent='';
    try{
      const data=await request('intro_save',{intro:text.value.trim()});
      display(data.intro);editor.close();
      find('[data-saved]').textContent=saved?'一言を保存しました。':'一言を削除しました。';
    }catch(e){if(e.kind==='auth')expired(e);else error.textContent=e.message;}
    finally{writing=false;refresh();}
  };
  return settings=>{
    if(!Object.hasOwn(settings,'intro')){mount.hidden=true;return;}
    mount.hidden=false;
    find('.intro-mode').hidden=!settings.intro_ai;
    display(settings.intro);
  };
}
